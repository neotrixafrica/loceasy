/**
 * SasPay integration for LocEasy.
 *
 * SasPay exposes a documented REST API for mobile money in West Africa. Togo
 * supports two networks:
 *   - `togocel`  (T-Money / Togocom)
 *   - `moov_tg`  (Moov Money)
 *
 * Payments can be a direct push (softpay) or require a redirect to a hosted
 * checkout page. The response of `initiateSasPayPayment` therefore exposes
 * `checkoutUrl`: when it is set, the browser must be redirected there.
 */

import { createHmac, timingSafeEqual } from 'crypto';

const SASPAY_API_KEY = process.env.SASPAY_SECRET_KEY || process.env.SASPAY_API_KEY;

function baseUrl(): string {
  if (process.env.SASPAY_BASE_URL) {
    return process.env.SASPAY_BASE_URL.replace(/\/$/, '');
  }
  // Safe default: never hit the live API unless production is explicit.
  const live = process.env.SASPAY_MODE === 'production';
  return live
    ? 'https://api.saspay.me/api/v1'
    : 'https://sandbox-api.saspay.me/api/v1';
}

export type SasPayStatus = 'pending' | 'success' | 'failed';
export type SasPayOperator = 'yas' | 'moov';

export interface SasPayPayment {
  id: string;
  status: SasPayStatus;
  checkoutUrl?: string;
  operator: SasPayOperator;
  message?: string;
  amount?: number;
  phone?: string;
  checkoutSession?: string;
}

export interface SasPayCheckoutSession {
  id: string;
  checkoutUrl: string;
  status: SasPayStatus;
  expiresAt?: string;
}

interface SasPayEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { message?: string; code?: string } | string;
  code?: number;
}

interface SasPayPaymentData {
  id?: string;
  status?: string;
  checkout_url?: string;
  message?: string;
  instructions?: string;
  amount?: string | number;
  net_amount?: string | number;
  msisdn?: string;
  network?: string;
  checkout_session?: string | null;
}

interface SasPayCheckoutData {
  id?: string;
  status?: string;
  checkout_url?: string;
  expires_at?: string | null;
  transaction_id?: string | null;
  transaction_status?: string | null;
}

function headers(idempotencyKey?: string): HeadersInit {
  if (!SASPAY_API_KEY) {
    throw new Error('SASPAY_SECRET_KEY is not configured');
  }
  return {
    Authorization: `Bearer ${SASPAY_API_KEY}`,
    'Content-Type': 'application/json',
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
  };
}

function errorMessage(envelope: SasPayEnvelope<unknown>, status: number): string {
  if (typeof envelope.error === 'string') return envelope.error;
  if (envelope.error?.message) return envelope.error.message;
  return `SasPay API error: ${status}`;
}

function normalizeStatus(value?: string): SasPayStatus {
  const status = (value || '').toUpperCase();
  if (status === 'SUCCESS' || status === 'SUCCESSFUL' || status === 'PAID') {
    return 'success';
  }
  if (
    status === 'FAILED' ||
    status === 'CANCELLED' ||
    status === 'CANCELED' ||
    status === 'REJECTED' ||
    status === 'EXPIRED'
  ) {
    return 'failed';
  }
  return 'pending';
}

function normalizeOperator(value?: string, fallback?: SasPayOperator): SasPayOperator {
  if (value === 'togocel' || value === 'yas' || value === 'tmoney') return 'yas';
  if (value === 'moov_tg' || value === 'moov') return 'moov';
  return fallback || 'yas';
}

export function sasPayNetwork(operator: SasPayOperator): 'togocel' | 'moov_tg' {
  return operator === 'yas' ? 'togocel' : 'moov_tg';
}

/**
 * Send a push payment request to the customer's phone.
 *
 * A non-empty `checkoutUrl` means no push was sent and the customer must be
 * redirected to SasPay's hosted page instead.
 */
export async function initiateSasPayPayment(input: {
  amount: number;
  description: string;
  reference: string;
  phone: string;
  operator: SasPayOperator;
  customer: { email: string; firstName: string; lastName: string };
  returnUrl?: string;
}): Promise<SasPayPayment> {
  const response = await fetch(`${baseUrl()}/payments/softpay/`, {
    method: 'POST',
    headers: headers(input.reference),
    body: JSON.stringify({
      amount: input.amount.toFixed(2),
      currency: 'XOF',
      country: 'TG',
      description: input.description,
      customer: {
        email: input.customer.email,
        first_name: input.customer.firstName || 'Client',
        last_name: input.customer.lastName || 'LocEasy',
        phone: input.phone,
      },
      network: sasPayNetwork(input.operator),
      metadata: { reference: input.reference },
      ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
    }),
    cache: 'no-store',
  });

  const envelope = (await response.json().catch(() => ({
    success: false,
    code: response.status,
  }))) as SasPayEnvelope<SasPayPaymentData>;

  if (!response.ok || !envelope.success || !envelope.data?.id) {
    throw new Error(errorMessage(envelope, response.status));
  }

  const data = envelope.data;
  return {
    id: data.id!,
    status: normalizeStatus(data.status),
    checkoutUrl: data.checkout_url || undefined,
    operator: normalizeOperator(data.network, input.operator),
    message: data.message || data.instructions,
    amount: data.amount !== undefined ? Number(data.amount) : input.amount,
    phone: data.msisdn || input.phone,
  };
}

/**
 * Create a hosted checkout page.
 *
 * The hosted page lets the customer pick their own mobile money network and
 * confirm the payment there. It is more reliable than a direct push when the
 * operator cannot be determined from the phone prefix (number portability).
 */
export async function createSasPayCheckoutSession(input: {
  amount: number;
  description: string;
  customer: { email: string; name: string; phone?: string };
  returnUrl?: string;
  metadata?: Record<string, string>;
  expiresAt?: Date;
}): Promise<SasPayCheckoutSession> {
  const response = await fetch(`${baseUrl()}/checkout-sessions/`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      amount: input.amount.toFixed(2),
      currency: 'XOF',
      country: 'TG',
      description: input.description,
      customer_email: input.customer.email,
      customer_name: input.customer.name,
      ...(input.customer.phone ? { customer_phone: input.customer.phone } : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
      ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
      ...(input.expiresAt ? { expires_at: input.expiresAt.toISOString() } : {}),
    }),
    cache: 'no-store',
  });

  const envelope = (await response.json().catch(() => ({
    success: false,
    code: response.status,
  }))) as SasPayEnvelope<SasPayCheckoutData>;

  if (
    !response.ok ||
    !envelope.success ||
    !envelope.data?.id ||
    !envelope.data.checkout_url
  ) {
    throw new Error(errorMessage(envelope, response.status));
  }

  const data = envelope.data;
  return {
    id: data.id!,
    checkoutUrl: data.checkout_url!,
    status: normalizeStatus(data.status),
    expiresAt: data.expires_at || undefined,
  };
}

/**
 * Read the real status of a hosted checkout session from SasPay.
 */
export async function checkSasPayCheckoutStatus(sessionId: string): Promise<{
  status: SasPayStatus;
  transactionId?: string;
  transactionStatus?: string;
}> {
  const response = await fetch(
    `${baseUrl()}/checkout-sessions/${encodeURIComponent(sessionId)}/status/`,
    {
      method: 'GET',
      headers: headers(),
      cache: 'no-store',
    }
  );

  const envelope = (await response.json().catch(() => ({
    success: false,
    code: response.status,
  }))) as SasPayEnvelope<SasPayCheckoutData>;

  if (!response.ok || !envelope.success || !envelope.data) {
    throw new Error(errorMessage(envelope, response.status));
  }

  const data = envelope.data;
  return {
    status: normalizeStatus(data.transaction_status || data.status),
    transactionId: data.transaction_id || undefined,
    transactionStatus: data.transaction_status || undefined,
  };
}

/**
 * Re-check the real status of a payment on SasPay's side.
 */
export async function checkSasPayStatus(paymentId: string): Promise<SasPayPayment> {
  const response = await fetch(
    `${baseUrl()}/payments/${encodeURIComponent(paymentId)}/verify/`,
    {
      method: 'GET',
      headers: headers(),
      cache: 'no-store',
    }
  );

  const envelope = (await response.json().catch(() => ({
    success: false,
    code: response.status,
  }))) as SasPayEnvelope<SasPayPaymentData>;

  if (!response.ok || !envelope.success || !envelope.data) {
    throw new Error(errorMessage(envelope, response.status));
  }

  const data = envelope.data;
  return {
    id: data.id || paymentId,
    status: normalizeStatus(data.status),
    operator: normalizeOperator(data.network),
    message: data.message,
    amount:
      data.amount !== undefined && Number.isFinite(Number(data.amount))
        ? Number(data.amount)
        : undefined,
    phone: data.msisdn,
    checkoutSession: data.checkout_session || undefined,
  };
}

/**
 * Validate a SasPay webhook signature.
 *
 * Signature = HMAC-SHA256(signingSecret, `${timestamp}.${rawBody}`).
 * Timestamps older than five minutes are rejected to prevent replay.
 */
export function verifySasPayWebhook(
  rawBody: string,
  signature: string | null,
  timestamp: string | null,
  secret: string | undefined = process.env.SASPAY_WEBHOOK_SECRET
): boolean {
  if (!secret || !signature || !timestamp) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Format a Togo phone number for SasPay (international format, no spaces).
 */
export function formatSasPayPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('228')) return `+${digits}`;
  if (digits.startsWith('0')) return `+228${digits.slice(1)}`;
  return `+228${digits}`;
}
