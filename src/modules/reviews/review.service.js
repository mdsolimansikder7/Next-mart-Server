import { Types } from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { OrderModel } from '../orders/order.model.js';
import { ProductModel } from '../products/product.model.js';
import { ReviewModel } from './review.model.js';
export async function recalculateProductRating(productId) {
    const objectId = typeof productId === 'string' ? new Types.ObjectId(productId) : productId;
    const [stats] = await ReviewModel.aggregate([
        { $match: { productId: objectId, isRemoved: false } },
        {
            $group: {
                _id: '$productId',
                averageRating: { $avg: '$rating' },
                reviewCount: { $sum: 1 },
            },
        },
    ]);
    await ProductModel.findByIdAndUpdate(objectId, {
        $set: {
            averageRating: stats ? Math.round(stats.averageRating * 100) / 100 : 0,
            reviewCount: stats ? stats.reviewCount : 0,
        },
    });
}
export async function getLatestPublicReviews(limit = 10) {
    const safeLimit = Math.min(Math.max(limit, 1), 30);
    return ReviewModel.find({ isRemoved: false })
        .populate('userId', 'name avatar')
        .populate('productId', 'name slug previewImages price')
        .sort({ createdAt: -1 })
        .limit(safeLimit)
        .lean();
}
export async function getProductReviews(productId, pagination) {
    const filter = { productId: new Types.ObjectId(productId), isRemoved: false };
    const [data, total] = await Promise.all([
        ReviewModel.find(filter)
            .populate('userId', 'name avatar')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        ReviewModel.countDocuments(filter),
    ]);
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
export async function getMyReviews(userId, pagination) {
    const filter = { userId, isRemoved: false };
    const [rawData, total] = await Promise.all([
        ReviewModel.find(filter)
            .populate('productId', 'name slug previewImages price')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        ReviewModel.countDocuments(filter),
    ]);
    const data = rawData.map((rev) => ({
        ...rev,
        id: rev._id.toString(),
        productName: typeof rev.productId === 'object' && rev.productId?.name ? rev.productId.name : '',
    }));
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
export async function getEligibleProductsForReview(userId) {
    const [paidOrders, existingReviews] = await Promise.all([
        OrderModel.find({ buyerId: userId, status: 'paid' })
            .select('items.productId items.name createdAt')
            .sort({ createdAt: -1 })
            .lean(),
        ReviewModel.find({ userId }).select('productId').lean(),
    ]);
    const reviewedProductIds = new Set(existingReviews.map((r) => r.productId.toString()));
    const purchasedMap = new Map();
    for (const order of paidOrders) {
        for (const item of order.items || []) {
            const pid = item.productId?.toString();
            if (pid && !reviewedProductIds.has(pid) && !purchasedMap.has(pid)) {
                purchasedMap.set(pid, item.name);
            }
        }
    }
    if (purchasedMap.size === 0) {
        return [];
    }
    const products = await ProductModel.find({
        _id: { $in: Array.from(purchasedMap.keys()).map((id) => new Types.ObjectId(id)) },
        status: 'approved',
        sellerId: { $ne: userId },
    })
        .select('name slug previewImages price')
        .lean();
    return products.map((p) => ({
        _id: p._id.toString(),
        id: p._id.toString(),
        name: p.name,
        productName: p.name,
        slug: p.slug,
        price: p.price,
        previewImages: p.previewImages || [],
    }));
}
export async function createReview(userId, input) {
    const product = await ProductModel.findById(input.productId).select('sellerId status').lean();
    if (!product || product.status !== 'approved') {
        throw new AppError('Approved product not found', 404);
    }
    // Cannot review own product
    if (product.sellerId.toString() === userId.toString()) {
        throw new AppError('You cannot review your own product', 403, {
            code: 'SELF_REVIEW_FORBIDDEN',
        });
    }
    // Paid purchase only
    const paidOrder = await OrderModel.findOne({
        buyerId: userId,
        status: 'paid',
        'items.productId': product._id,
    })
        .select('_id')
        .lean();
    if (!paidOrder) {
        throw new AppError('You must complete a paid purchase of this product before reviewing it', 403, {
            code: 'PURCHASE_REQUIRED',
        });
    }
    // One review per product per user
    const existing = await ReviewModel.findOne({ productId: product._id, userId }).lean();
    if (existing) {
        throw new AppError('You have already reviewed this product', 409, {
            code: 'REVIEW_ALREADY_EXISTS',
        });
    }
    const review = await ReviewModel.create({
        productId: product._id,
        userId,
        orderId: paidOrder._id,
        rating: input.rating,
        title: input.title,
        comment: input.comment,
    });
    await recalculateProductRating(product._id);
    return review;
}
export async function updateReview(reviewId, input) {
    const review = await ReviewModel.findById(reviewId);
    if (!review || review.isRemoved) {
        throw new AppError('Review not found', 404);
    }
    if (input.rating !== undefined)
        review.rating = input.rating;
    if (input.title !== undefined)
        review.title = input.title;
    if (input.comment !== undefined)
        review.comment = input.comment;
    await review.save();
    await recalculateProductRating(review.productId);
    return review;
}
export async function deleteReview(reviewId) {
    const review = await ReviewModel.findByIdAndDelete(reviewId).lean();
    if (!review) {
        throw new AppError('Review not found', 404);
    }
    await recalculateProductRating(review.productId);
    return review;
}
