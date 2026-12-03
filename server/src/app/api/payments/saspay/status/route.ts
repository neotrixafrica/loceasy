import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { checkSasPayStatus } from '@/lib/saspay';
import { fulfillPaidReference, markPaymentFailed } from '@/lib/kagopay-fulfillment';

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const reference = searchParams.get('reference');

    if (!reference) {
      return NextResponse.json({ error: 'Reference required' }, { status: 400 });
    }

    const paymentLink = await db.paymentLink.findFirst({
      where: { feexpayId: reference },
      include: { booking: { select: { tenantId: true } } },
    });
    if (!paymentLink) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
    }
    if (paymentLink.booking.tenantId !== currentUser.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const status = await checkSasPayStatus(reference);

    if (status.status === 'success') {
      if (typeof status.amount === 'number' && status.amount !== paymentLink.amount) {
        return NextResponse.json({ error: 'Payment amount mismatch' }, { status: 409 });
      }

      const fulfillment = await fulfillPaidReference(reference, {
        operator: status.operator,
        phone: status.phone,
      });

      if (!fulfillment.ok) {
        return NextResponse.json(
          { error: fulfillment.error },
          { status: fulfillment.status }
        );
      }
      return NextResponse.json({ ...status, status: 'success', fulfilled: true });
    }

    if (status.status === 'failed') {
      await markPaymentFailed(reference);
    }

    return NextResponse.json(status);
  } catch (error) {
    console.error('Error checking SasPay status:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
