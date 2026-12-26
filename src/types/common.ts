import { Types } from 'mongoose';

export type UserRole = 'buyer' | 'seller' | 'admin';
export type UserStatus = 'active' | 'blocked';
export type SellerApplicationStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type ProductStatus = 'pending' | 'approved' | 'rejected' | 'archived';
export type OrderStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'cancelled';
export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'expired' | 'cancelled' | 'refunded';

export interface AuthenticatedUser {
  id: string;
  _id: Types.ObjectId;
  authUserId?: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
}

export interface PaginationQuery {
  page: number;
  limit: number;
  skip: number;
}
