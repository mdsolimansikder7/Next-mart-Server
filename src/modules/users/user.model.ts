import mongoose, { Document, Schema, Types } from 'mongoose';
import { SellerApplicationStatus, UserRole, UserStatus } from '../../types/common';

export interface ISellerApplication {
  status: SellerApplicationStatus;
  storeName?: string;
  bio?: string;
  portfolioUrl?: string;
  skills?: string[];
  appliedAt?: Date;
  reviewedAt?: Date;
  reviewedBy?: Types.ObjectId;
  rejectionReason?: string;
}

export interface IVerification {
  emailVerified: boolean;
  verifiedAt?: Date;
  isVerifiedCreator: boolean;
}

export interface IUsedCoupon {
  code: string;
  orderId?: Types.ObjectId;
  usedAt: Date;
}

export interface IManagedCoupon {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  usedCount: number;
  isActive: boolean;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUser extends Document {
  _id: Types.ObjectId;
  authUserId?: string;
  email: string;
  name: string;
  avatar?: string;
  bio?: string;
  website?: string;
  socialLinks?: {
    twitter?: string;
    github?: string;
    dribbble?: string;
    portfolio?: string;
  };
  provider: 'credentials' | 'google';
  role: UserRole;
  status: UserStatus;
  wishlist: Types.ObjectId[];
  sellerApplication: ISellerApplication;
  verification: IVerification;
  usedCoupons: IUsedCoupon[];
  managedCoupons: IManagedCoupon[];
  createdAt: Date;
  updatedAt: Date;
}

const sellerApplicationSchema = new Schema<ISellerApplication>(
  {
    status: {
      type: String,
      enum: ['none', 'pending', 'approved', 'rejected'],
      default: 'none',
    },
    storeName: { type: String, trim: true, maxlength: 100 },
    bio: { type: String, trim: true, maxlength: 1000 },
    portfolioUrl: { type: String, trim: true, maxlength: 500 },
    skills: [{ type: String, trim: true, maxlength: 50 }],
    appliedAt: { type: Date },
    reviewedAt: { type: Date },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const verificationSchema = new Schema<IVerification>(
  {
    emailVerified: { type: Boolean, default: false },
    verifiedAt: { type: Date },
    isVerifiedCreator: { type: Boolean, default: false },
  },
  { _id: false }
);

const usedCouponSchema = new Schema<IUsedCoupon>(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    usedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const managedCouponSchema = new Schema<IManagedCoupon>(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    discountType: { type: String, enum: ['percentage', 'fixed'], required: true },
    discountValue: { type: Number, required: true, min: 0.01 },
    minOrderAmount: { type: Number, default: 0, min: 0 },
    maxDiscountAmount: { type: Number, min: 0 },
    usageLimit: { type: Number, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new Schema<IUser>(
  {
    authUserId: { type: String, trim: true, sparse: true },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    avatar: { type: String, trim: true },
    bio: { type: String, trim: true, maxlength: 1000 },
    website: { type: String, trim: true, maxlength: 300 },
    socialLinks: {
      twitter: { type: String, trim: true, maxlength: 300 },
      github: { type: String, trim: true, maxlength: 300 },
      dribbble: { type: String, trim: true, maxlength: 300 },
      portfolio: { type: String, trim: true, maxlength: 300 },
    },
    provider: {
      type: String,
      enum: ['credentials', 'google'],
      default: 'credentials',
    },
    role: {
      type: String,
      enum: ['buyer', 'seller', 'admin'],
      default: 'buyer',
    },
    status: {
      type: String,
      enum: ['active', 'blocked'],
      default: 'active',
    },
    wishlist: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    sellerApplication: {
      type: sellerApplicationSchema,
      default: () => ({ status: 'none' }),
    },
    verification: {
      type: verificationSchema,
      default: () => ({ emailVerified: false, isVerifiedCreator: false }),
    },
    usedCoupons: {
      type: [usedCouponSchema],
      default: [],
    },
    managedCoupons: {
      type: [managedCouponSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

// Required unique index on email
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1 });
userSchema.index({ 'managedCoupons.code': 1 });

export const UserModel = mongoose.model<IUser>('User', userSchema);
