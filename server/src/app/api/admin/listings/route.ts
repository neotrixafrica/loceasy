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

    const listings = await db.listing.findMany({
      where: {
        ...(status === 'pending' ? { verified: false } : {}),
        ...(status === 'verified' ? { verified: true } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { city: { contains: search, mode: 'insensitive' } },
                { quartier: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        title: true,
        description: true,
        price: true,
        type: true,
        city: true,
        quartier: true,
        images: true,
        status: true,
        available: true,
        verified: true,
        verificationDate: true,
        createdAt: true,
        landlord: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            verified: true,
          },
        },
      },
    });

    return NextResponse.json({ listings });
  } catch (error) {
    console.error('Error fetching admin listings:', error);
    return NextResponse.json({ error: 'Failed to fetch listings' }, { status: 500 });
  }
}
