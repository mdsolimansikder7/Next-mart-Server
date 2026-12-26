import mongoose, { Schema } from 'mongoose';
const paymentSchema = new Schema({
    orderId: {
        type: Schema.Types.ObjectId,
        ref: 'Order',
        required: true,
    },
    buyerId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    transactionId: {
        type: String,
        required: true,
        trim: true,
    },
    stripeSessionId: {
        type: String,
        trim: true,
    },
    amount: {
        type: Number,
        required: true,
        min: 0,
    },
    currency: {
        type: String,
        default: 'usd',
        lowercase: true,
    },
    status: {
        type: String,
        enum: ['pending', 'succeeded', 'failed', 'expired', 'cancelled', 'refunded'],
        default: 'pending',
    },
    provider: {
        type: String,
        enum: ['stripe'],
        default: 'stripe',
    },
    paymentMethodType: {
        type: String,
        trim: true,
    },
    failureReason: {
        type: String,
        trim: true,
        maxlength: 500,
    },
    paidAt: {
        type: Date,
    },
}, {
    timestamps: true,
    collection: 'payments',
});
// Required index on transactionId
paymentSchema.index({ transactionId: 1 }, { unique: true });
paymentSchema.index({ stripeSessionId: 1 }, { sparse: true });
paymentSchema.index({ orderId: 1 });
paymentSchema.index({ buyerId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });
export const PaymentModel = mongoose.model('Payment', paymentSchema);
