import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { checkSasPayStatus, verifySasPayWebhook } from '@/lib/saspay';
import { fulfillPaidReference, markPaymentFailed } from '@/lib/kagopay-fulfillment';

interface SasPayWebhookData {
  id?: string;
  status?: string;
  amount?: string | number;
  net_amount?: string | number;
  network?: string;
  msisdn?: string;
}

export async function GET() {
  return NextResponse.json({ ok: true, provider: 'saspay' });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const secret = process.env.SASPAY_WEBHOOK_SECRET;

    // Before the signing secret is configured, acknowledge the dashboard's
    // URL validation and ignore every event. Processing unsigned events would
    // let anyone mark a booking as paid.
    if (!secret) {
      return NextResponse.json({ received: true, configured: false });
    }

    const valid = verifySasPayWebhook(
      rawBody,
      request.headers.get('x-webhook-signature'),
      request.headers.get('x-webhook-timestamp'),
      secret
    );
    if (!valid) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
    }

    let payload: { event?: string; data?: SasPayWebhookData };
    try {
      payload = JSON.parse(rawBody) as { event?: string; data?: SasPayWebhookData };
    } catch {
      return NextResponse.json({ received: true, ignored: true });
    }
    const event = payload.event || '';

    // SasPay's dashboard URL check and test event do not always carry a
    // payment id. Acknowledge them without touching any payment.
    if (event === 'webhook.test' || !event) {
      return NextResponse.json({ received: true, test: true });
    }

    const data = payload.data;
    if (!data?.id) {
      return NextResponse.json({ error: 'Missing payment id' }, { status: 400 });
    }

    let paymentLink = await db.paymentLink.findFirst({
      where: { feexpayId: data.id },
    });
    let linkReference = data.id;

    if (!paymentLink) {
      // Hosted checkout links store `cs_<sessionId>` until the customer pays.
      // Resolve the session so the transaction can still be matched.
      try {
        const transaction = await checkSasPayStatus(data.id);
        const sessionId = transaction.checkoutSession;
        if (sessionId) {
          const sessionReference = `cs_${sessionId}`;
          const sessionLink = await db.paymentLink.findFirst({
            where: { feexpayId: sessionReference },
          });
          if (sessionLink) {
            paymentLink = sessionLink;
            linkReference = sessionReference;
            if (event === 'transaction.success' || data.status === 'SUCCESS') {
              await db.paymentLink.updateMany({
                where: { id: sessionLink.id, feexpayId: sessionReference },
                data: { feexpayId: data.id },
              });
              linkReference = data.id;
            }
          }
        }
      } catch (error) {
        console.error('SasPay webhook: could not resolve checkout session', error);
      }
    }

    if (!paymentLink) {
      // Acknowledge so SasPay does not retry forever for a payment we do not
      // know about (for example a payment created in another environment).
      console.warn('SasPay webhook: payment link not found', data.id);
      return NextResponse.json({ received: true, ignored: true });
    }

    if (event === 'transaction.success' || data.status === 'SUCCESS') {
      const receivedAmount = Number(data.amount);
      if (!Number.isFinite(receivedAmount) || receivedAmount !== paymentLink.amount) {
        return NextResponse.json({ error: 'Payment amount mismatch' }, { status: 409 });
      }

      const operator = data.network === 'togocel' ? 'yas' : 'moov';
      const result = await fulfillPaidReference(data.id, {
        operator,
        phone: data.msisdn,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({ received: true, processed: true });
    }

    if (
      event === 'transaction.failed' ||
      event === 'transaction.cancelled' ||
      data.status === 'FAILED' ||
      data.status === 'CANCELLED'
    ) {
      await markPaymentFailed(linkReference);
      return NextResponse.json({ received: true, processed: true });
    }

    return NextResponse.json({ received: true, ignored: true });
  } catch (error) {
    console.error('Error processing SasPay webhook:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
