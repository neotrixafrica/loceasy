/**
 * KagoPay integration for LocEasy.
 * Supports Yas Togo and Moov Togo mobile money payments.
 *
 * KagoPay exposes a single host (production and sandbox keys use the same
 * endpoints). The API key itself determines whether the account is in
 * sandbox or live mode.
 */

const KAGOPAY_BASE_URL = (process.env.KAGOPAY_BASE_URL || 'https://kagoservices.com').replace(/\/$/, '');

const KAGOPAY_API_KEY = process.env.KAGOPAY_API_KEY;

export interface KagoPayPaymentRequest {
  phone: string;
  amount: number;
  description: string;
  reference?: string;
  operator?: 'yas' | 'moov';
}

export interface KagoPayPaymentResponse {
  status: 'pending' | 'success' | 'failed';
  reference: string;
  operator: 'yas' | 'moov';
  message?: string;
  amount?: number;
  phone?: string;
}

function authHeaders(): HeadersInit {
  if (!KAGOPAY_API_KEY) {
    throw new Error('KAGOPAY_API_KEY is not configured');
  }
  return {
    Authorization: `Bearer ${KAGOPAY_API_KEY}`,
    'Content-Type': 'application/json',
  };
}

function normalizeResult(
  result: Record<string, unknown>,
  fallbackReference: string,
  fallbackOperator?: 'yas' | 'moov'
): KagoPayPaymentResponse {
  const rawStatus = String(result.status ?? 'pending').toLowerCase();
  const status =
    rawStatus === 'success' || rawStatus === 'completed' || rawStatus === 'paid'
      ? 'success'
      : rawStatus === 'failed' || rawStatus === 'cancelled' || rawStatus === 'canceled'
        ? 'failed'
        : 'pending';

  const rawAmount = result.amount;
  const amount =
    rawAmount !== null && rawAmount !== undefined && Number.isFinite(Number(rawAmount))
      ? Number(rawAmount)
      : undefined;

  const operator =
    result.operator === 'yas' || result.operator === 'moov'
      ? result.operator
      : fallbackOperator || 'yas';

  return {
    status,
    reference:
      typeof result.reference === 'string' && result.reference
        ? result.reference
        : fallbackReference,
    operator,
    message: typeof result.message === 'string' ? result.message : undefined,
    amount,
    phone: typeof result.phone === 'string' ? result.phone : undefined,
  };
}

/**
 * Initiate a mobile money payment via KagoPay.
 */
export async function initiateKagoPayPayment(
  data: KagoPayPaymentRequest
): Promise<KagoPayPaymentResponse> {
  const response = await fetch(`${KAGOPAY_BASE_URL}/api/v1/initiate.php`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      phone: data.phone,
      amount: data.amount,
      description: data.description,
      reference: data.reference,
      operator: data.operator,
    }),
    cache: 'no-store',
  });

  const result = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    throw new Error(
      typeof result.error === 'string' ? result.error : `KagoPay API error: ${response.status}`
    );
  }

  return normalizeResult(result, data.reference || '', data.operator);
}

/**
 * Check the status of a KagoPay transaction.
 */
export async function checkKagoPayStatus(
  reference: string
): Promise<KagoPayPaymentResponse> {
  const response = await fetch(
    `${KAGOPAY_BASE_URL}/api/v1/status.php?ref=${encodeURIComponent(reference)}`,
    {
      method: 'GET',
      headers: authHeaders(),
      cache: 'no-store',
    }
  );

  const result = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    throw new Error(
      typeof result.error === 'string' ? result.error : `KagoPay API error: ${response.status}`
    );
  }

  return normalizeResult(result, reference);
}

/**
 * Format phone number for Togo (add 228 prefix if missing).
 */
export function formatTogoPhone(phone: string): string {
  // Keep digits only so local and international formats normalize consistently.
  const cleaned = phone.replace(/\D/g, '');

  // If starts with 0, replace with 228
  if (cleaned.startsWith('0')) {
    return '228' + cleaned.substring(1);
  }

  // If already has 228 prefix, return as is
  if (cleaned.startsWith('228')) {
    return cleaned;
  }

  // If 8 digits, add 228 prefix
  if (cleaned.length === 8) {
    return '228' + cleaned;
  }

  return cleaned;
}
