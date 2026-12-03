import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { isAdmin } from '@/lib/admin';

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser || !isAdmin(currentUser)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [
      totalUsers,
      tenants,
      landlords,
      pendingIdentities,
      totalListings,
      availableListings,
      rentedListings,
      pendingListings,
      totalBookings,
      pendingBookings,
      paidBookings,
      paidPayments,
      pendingReports,
      recentUsers,
      recentBookings,
    ] = await Promise.all([
      db.user.count(),
      db.user.count({ where: { role: 'tenant' } }),
      db.user.count({ where: { role: 'landlord' } }),
      db.user.count({ where: { verificationStatus: 'pending' } }),
      db.listing.count(),
      db.listing.count({ where: { available: true } }),
      db.listing.count({ where: { status: 'rented' } }),
      db.listing.count({ where: { verified: false } }),
      db.booking.count(),
      db.booking.count({ where: { status: 'pending' } }),
      db.booking.count({ where: { paymentStatus: 'paid' } }),
      db.payment.aggregate({
        where: { status: 'paid' },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      db.report.count({ where: { status: 'pending' } }),
      db.user.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          verified: true,
          createdAt: true,
        },
      }),
      db.booking.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          status: true,
          paymentStatus: true,
          createdAt: true,
          tenant: { select: { name: true } },
          listing: { select: { title: true } },
        },
      }),
    ]);

    return NextResponse.json({
      users: {
        total: totalUsers,
        tenants,
        landlords,
        pendingVerification: pendingIdentities,
      },
      listings: {
        total: totalListings,
        available: availableListings,
        rented: rentedListings,
        pendingVerification: pendingListings,
      },
      bookings: {
        total: totalBookings,
        pending: pendingBookings,
        paid: paidBookings,
      },
      payments: {
        count: paidPayments._count._all,
        revenue: paidPayments._sum.amount || 0,
      },
      reports: {
        pending: pendingReports,
      },
      recentUsers,
      recentBookings,
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
  }
}
