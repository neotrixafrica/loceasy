import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { isAdmin } from '@/lib/admin';

export async function GET(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser || !isAdmin(currentUser)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const status = req.nextUrl.searchParams.get('status');
    const search = req.nextUrl.searchParams.get('search')?.trim();

    const users = await db.user.findMany({
      where: {
        ...(status === 'pending' || status === 'verified' || status === 'rejected'
          ? { verificationStatus: status }
          : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ verificationSubmittedAt: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        avatar: true,
        verified: true,
        verificationStatus: true,
        verificationDoc: true,
        verificationDocType: true,
        verificationSubmittedAt: true,
        verificationReviewedAt: true,
        verificationRejectionReason: true,
        city: true,
        createdAt: true,
        _count: { select: { listings: true, bookings: true } },
      },
    });

    return NextResponse.json({ users });
  } catch (error) {
    console.error('Error fetching admin users:', error);
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
  }
}
