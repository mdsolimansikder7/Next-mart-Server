import mongoose, { Document, Schema, Types } from 'mongoose';
import { ProductStatus } from '../../types/common';

export interface IProductUpdateLog {
  version: string;
  changelog: string;
  editedFields: string[];
  updatedAt: Date;
}

export interface IProduct extends Document {
  _id: Types.ObjectId;
  sellerId: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  shortDescription?: string;
  price: number;
  category: Types.ObjectId;
  tags: string[];
  fileType: string;
  fileSize?: number;
  /**
   * Private storage object key ONLY — never exposed in public responses.
   * Paid buyers receive temporary signed download URLs.
   */
  fileKey: string;
  previewImages: string[];
  demoUrl?: string;
  version: string;
  status: ProductStatus;
  rejectionReason?: string;
  isFeatured: boolean;
  totalSales: number;
  averageRating: number;
  reviewCount: number;
  updateLog: IProductUpdateLog[];
  createdAt: Date;
  updatedAt: Date;
}

const updateLogSchema = new Schema<IProductUpdateLog>(
  {
    version: { type: String, required: true, trim: true, maxlength: 30 },
    changelog: { type: String, required: true, trim: true, maxlength: 1000 },
    editedFields: [{ type: String, trim: true }],
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const productSchema = new Schema<IProduct>(
  {
    sellerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 8000,
    },
    shortDescription: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    price: {
      type: Number,
      required: true,
      min: 0.5,
      max: 100000,
    },
    category: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    tags: {
      type: [{ type: String, trim: true, lowercase: true, maxlength: 40 }],
      default: [],
    },
    fileType: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 30,
    },
    fileSize: {
      type: Number,
      min: 0,
    },
    fileKey: {
      type: String,
      required: true,
      trim: true,
      select: false, // Never returned unless explicitly selected
    },
    previewImages: {
      type: [{ type: String, trim: true }],
      default: [],
    },
    demoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    version: {
      type: String,
      default: '1.0.0',
      trim: true,
      maxlength: 30,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'archived'],
      default: 'pending',
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    totalSales: {
      type: Number,
      default: 0,
      min: 0,
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    updateLog: {
      type: [updateLogSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'products',
  }
);

// Required compound index
productSchema.index({ status: 1, category: 1, price: 1, totalSales: -1, createdAt: -1 });
// Required text index on name, description, tags
productSchema.index({ name: 'text', description: 'text', tags: 'text' });
productSchema.index({ sellerId: 1, status: 1, createdAt: -1 });
productSchema.index({ slug: 1 }, { unique: true });

export const ProductModel = mongoose.model<IProduct>('Product', productSchema);
