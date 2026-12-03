export type Lang = 'fr' | 'en' | 'ee' | 'kab';

export type UserRole = 'tenant' | 'landlord';

export type BookingStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type PaymentMethod = 'flooz' | 'tmoney' | 'wave' | 'orange_money' | 'cash';

export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string | null;
  role: UserRole;
  avatar?: string | null;
  verified: boolean;
  verificationStatus?: 'pending' | 'verified' | 'rejected';
  verificationDoc?: string | null;
  verificationDocType?: string | null;
  verificationSubmittedAt?: string | null;
  verificationReviewedAt?: string | null;
  verificationRejectionReason?: string | null;
  city?: string | null;
  trustScore?: number;
  totalListings?: number;
  totalBookings?: number;
  completedBookings?: number;
  totalReviews?: number;
  averageRating?: number;
  responseRate?: number;
  responseTime?: number;
  badge?: string;
  isAdmin?: boolean;
}

export interface Landlord {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  verified?: boolean;
  avatar?: string | null;
  trustScore?: number;
  badge?: string;
  totalListings?: number;
  totalBookings?: number;
  completedBookings?: number;
  totalReviews?: number;
  averageRating?: number;
  responseRate?: number;
  responseTime?: number;
}

export interface Listing {
  id: string;
  title: string;
  description: string;
  price: number;
  type: string;
  city: string;
  quartier?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  rooms: number;
  area?: number | null;
  amenities: string[];
  images: string[];
  rules?: string | null;
  status?: 'available' | 'viewing_in_progress' | 'reserved' | 'rented';
  available: boolean;
  verified?: boolean;
  verificationDate?: string | null;
  landlordId: string;
  landlord?: Landlord;
  averageRating?: number;
  reviewCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Booking {
  id: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  startDate: string;
  endDate: string;
  message?: string | null;
  tenantId: string;
  listingId: string;
  tenant?: Pick<User, 'id' | 'name' | 'phone' | 'avatar'>;
  listing?: Listing;
  payment?: Payment | null;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  amount: number;
  method: PaymentMethod;
  phone: string;
  status: PaymentStatus;
  transactionRef?: string | null;
  bookingId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  rating: number;
  comment?: string | null;
  listingId: string;
  tenantId: string;
  tenant?: Pick<User, 'id' | 'name' | 'avatar'>;
  createdAt: string;
}

export interface Message {
  id: string;
  content: string;
  senderId: string;
  receiverId: string;
  listingId?: string | null;
  read: boolean;
  createdAt: string;
}

export interface Favorite {
  id: string;
  userId: string;
  listingId: string;
  listing?: Listing;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  type: 'booking' | 'message' | 'payment' | 'system';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  link?: string;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface RegisterData extends AuthCredentials {
  name: string;
  phone?: string;
  role: UserRole;
}

export interface BookingInput {
  listingId: string;
  startDate: string;
  endDate: string;
  message?: string;
}

export interface PaymentInput {
  bookingId: string;
  method: PaymentMethod;
  phone: string;
  amount: number;
}

export interface PaymentVerifyInput {
  paymentId: string;
  code: string;
}

export interface AdminStats {
  users: { total: number; tenants: number; landlords: number; pendingVerification: number };
  listings: { total: number; available: number; rented: number; pendingVerification: number };
  bookings: { total: number; pending: number; paid: number };
  payments: { count: number; revenue: number };
  reports: { pending: number };
  recentUsers: Array<{
    id: string;
    name: string;
    email: string;
    role: UserRole;
    verified: boolean;
    createdAt: string;
  }>;
  recentBookings: Array<{
    id: string;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    createdAt: string;
    tenant: { name: string };
    listing: { title: string };
  }>;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  avatar: string | null;
  verified: boolean;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  verificationDoc: string | null;
  verificationDocType: string | null;
  verificationSubmittedAt: string | null;
  verificationReviewedAt: string | null;
  verificationRejectionReason: string | null;
  city: string | null;
  createdAt: string;
  _count: { listings: number; bookings: number };
}

export interface AdminListing {
  id: string;
  title: string;
  description: string;
  price: number;
  type: string;
  city: string;
  quartier: string | null;
  images: string[];
  status: string;
  available: boolean;
  verified: boolean;
  verificationDate: string | null;
  createdAt: string;
  landlord: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    verified: boolean;
  };
}

export interface AdminReport {
  id: string;
  type: 'user' | 'listing' | 'message';
  reason: string;
  description: string | null;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  createdAt: string;
  reporter: { id: string; name: string; email: string };
  targetUser: { id: string; name: string; email: string; phone: string | null } | null;
  listing: { id: string; title: string; landlordId: string } | null;
  message: { id: string; content: string; senderId: string } | null;
}
