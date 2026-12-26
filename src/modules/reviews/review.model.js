import mongoose, { Schema } from 'mongoose';
const reviewSchema = new Schema({
    productId: {
        type: Schema.Types.ObjectId,
        ref: 'Product',
        required: true,
    },
    userId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    orderId: {
        type: Schema.Types.ObjectId,
        ref: 'Order',
        required: true,
    },
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5,
    },
    title: {
        type: String,
        trim: true,
        maxlength: 140,
    },
    comment: {
        type: String,
        required: true,
        trim: true,
        minlength: 5,
        maxlength: 2000,
    },
    isRemoved: {
        type: Boolean,
        default: false,
    },
    removalReason: {
        type: String,
        trim: true,
        maxlength: 500,
    },
    removedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
    },
    removedAt: {
        type: Date,
    },
}, {
    timestamps: true,
    collection: 'reviews',
});
// Required unique index: one review per product per user
reviewSchema.index({ productId: 1, userId: 1 }, { unique: true });
reviewSchema.index({ productId: 1, isRemoved: 1, createdAt: -1 });
reviewSchema.index({ userId: 1, isRemoved: 1, createdAt: -1 });
reviewSchema.index({ isRemoved: 1, createdAt: -1 });
export const ReviewModel = mongoose.model('Review', reviewSchema);
