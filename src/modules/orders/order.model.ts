import mongoose, { Document, Schema, Types } from 'mongoose';
import { OrderStatus } from '../../types/common';

export interface IOrderItem {
  productId: Types.ObjectId;
  sellerId: Types.ObjectId;
  name: string;
  price: number;
  commissionAmount: number;
  sellerNetAmount: number;
  fileType: string;
  fileKey: string;
}

export interface IOrder extends Document {
  _id: Types.ObjectId;
  orderNumber: string;
  buyerId: Types.ObjectId;
  buyerEmail: string;
  items: IOrderItem[];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  totalAmount: number;
  currency: string;
  status: OrderStatus;
  stripeSessionId?: string;
  downloadAccessGranted: boolean;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    commissionAmount: { type: Number, required: true, min: 0 },
    sellerNetAmount: { type: Number, required: true, min: 0 },
    fileType: { type: String, required: true, trim: true },
    fileKey: { type: String, required: true, trim: true, select: false },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    buyerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    buyerEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (arr: IOrderItem[]) => arr.length > 0,
        message: 'Order must contain at least one item',
      },
    },
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, uppercase: true, trim: true },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'usd', lowercase: true },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'expired', 'cancelled'],
      default: 'pending',
    },
    stripeSessionId: { type: String, trim: true },
    downloadAccessGranted: { type: Boolean, default: false },
    paidAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'orders',
  }
);

// Required index
orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ stripeSessionId: 1 }, { sparse: true });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ 'items.sellerId': 1, status: 1, createdAt: -1 });

export const OrderModel = mongoose.model<IOrder>('Order', orderSchema);
