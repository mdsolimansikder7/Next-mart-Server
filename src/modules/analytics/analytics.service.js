import { OrderModel } from '../orders/order.model.js';
import { ProductModel } from '../products/product.model.js';
import { ReviewModel } from '../reviews/review.model.js';
import { UserModel } from '../users/user.model.js';
function round2(n) {
    return Math.round(n * 100) / 100;
}
/**
 * Buyer Dashboard Analytics (Aggregation Pipelines)
 */
export async function getBuyerStats(buyerId) {
    const [orderSummary, monthlySpending, categoryBreakdown, reviewSummary] = await Promise.all([
        OrderModel.aggregate([
            { $match: { buyerId } },
            {
                $group: {
                    _id: '$status',
                    orderCount: { $sum: 1 },
                    totalSpent: { $sum: '$totalAmount' },
                    totalItems: { $sum: { $size: '$items' } },
                },
            },
        ]),
        OrderModel.aggregate([
            { $match: { buyerId, status: 'paid' } },
            {
                $group: {
                    _id: {
                        year: { $year: { $ifNull: ['$paidAt', '$createdAt'] } },
                        month: { $month: { $ifNull: ['$paidAt', '$createdAt'] } },
                    },
                    orders: { $sum: 1 },
                    spent: { $sum: '$totalAmount' },
                },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
                $project: {
                    _id: 0,
                    month: {
                        $concat: [
                            { $toString: '$_id.year' },
                            '-',
                            {
                                $cond: [
                                    { $lt: ['$_id.month', 10] },
                                    { $concat: ['0', { $toString: '$_id.month' }] },
                                    { $toString: '$_id.month' },
                                ],
                            },
                        ],
                    },
                    orders: 1,
                    spent: { $round: ['$spent', 2] },
                },
            },
        ]),
        OrderModel.aggregate([
            { $match: { buyerId, status: 'paid' } },
            { $unwind: '$items' },
            {
                $lookup: {
                    from: 'products',
                    localField: 'items.productId',
                    foreignField: '_id',
                    as: 'product',
                },
            },
            { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
            {
                $lookup: {
                    from: 'categories',
                    localField: 'product.category',
                    foreignField: '_id',
                    as: 'categoryDoc',
                },
            },
            { $unwind: { path: '$categoryDoc', preserveNullAndEmptyArrays: true } },
            {
                $group: {
                    _id: { $ifNull: ['$categoryDoc.name', 'Uncategorized'] },
                    purchasedCount: { $sum: 1 },
                    totalSpent: { $sum: '$items.price' },
                },
            },
            {
                $project: {
                    _id: 0,
                    category: '$_id',
                    purchasedCount: 1,
                    totalSpent: { $round: ['$totalSpent', 2] },
                },
            },
            { $sort: { purchasedCount: -1 } },
        ]),
        ReviewModel.aggregate([
            { $match: { userId: buyerId, isRemoved: false } },
            {
                $group: {
                    _id: null,
                    reviewsWritten: { $sum: 1 },
                    averageRatingGiven: { $avg: '$rating' },
                },
            },
        ]),
    ]);
    const paidStats = orderSummary.find((s) => s._id === 'paid');
    const totalOrders = orderSummary.reduce((acc, s) => acc + s.orderCount, 0);
    return {
        totals: {
            totalOrders,
            paidOrders: paidStats?.orderCount || 0,
            purchasedProducts: paidStats?.totalItems || 0,
            totalSpent: round2(paidStats?.totalSpent || 0),
            reviewsWritten: reviewSummary[0]?.reviewsWritten || 0,
            averageRatingGiven: round2(reviewSummary[0]?.averageRatingGiven || 0),
        },
        monthlySpending,
        categoryDistribution: categoryBreakdown,
    };
}
/**
 * Seller Dashboard Analytics (Aggregation Pipelines — paid orders only, 10% commission / 90% net)
 */
export async function getSellerStats(sellerId) {
    const [salesTotals, monthlySalesRevenue, productSummary, categoryDistribution, bestSellers,] = await Promise.all([
        OrderModel.aggregate([
            { $match: { status: 'paid', 'items.sellerId': sellerId } },
            { $unwind: '$items' },
            { $match: { 'items.sellerId': sellerId } },
            {
                $group: {
                    _id: null,
                    totalSales: { $sum: 1 },
                    grossRevenue: { $sum: { $add: ['$items.commissionAmount', '$items.sellerNetAmount'] } },
                    platformCommission: { $sum: '$items.commissionAmount' },
                    netEarnings: { $sum: '$items.sellerNetAmount' },
                },
            },
        ]),
        OrderModel.aggregate([
            { $match: { status: 'paid', 'items.sellerId': sellerId } },
            { $unwind: '$items' },
            { $match: { 'items.sellerId': sellerId } },
            {
                $group: {
                    _id: {
                        year: { $year: { $ifNull: ['$paidAt', '$createdAt'] } },
                        month: { $month: { $ifNull: ['$paidAt', '$createdAt'] } },
                    },
                    salesCount: { $sum: 1 },
                    grossRevenue: { $sum: { $add: ['$items.commissionAmount', '$items.sellerNetAmount'] } },
                    netEarnings: { $sum: '$items.sellerNetAmount' },
                },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
                $project: {
                    _id: 0,
                    month: {
                        $concat: [
                            { $toString: '$_id.year' },
                            '-',
                            {
                                $cond: [
                                    { $lt: ['$_id.month', 10] },
                                    { $concat: ['0', { $toString: '$_id.month' }] },
                                    { $toString: '$_id.month' },
                                ],
                            },
                        ],
                    },
                    salesCount: 1,
                    grossRevenue: { $round: ['$grossRevenue', 2] },
                    netEarnings: { $round: ['$netEarnings', 2] },
                },
            },
        ]),
        ProductModel.aggregate([
            { $match: { sellerId } },
            {
                $group: {
                    _id: null,
                    totalProducts: { $sum: 1 },
                    approvedProducts: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
                    pendingProducts: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
                    averageRating: {
                        $avg: { $cond: [{ $gt: ['$reviewCount', 0] }, '$averageRating', null] },
                    },
                    totalReviews: { $sum: '$reviewCount' },
                },
            },
        ]),
        ProductModel.aggregate([
            { $match: { sellerId } },
            {
                $lookup: {
                    from: 'categories',
                    localField: 'category',
                    foreignField: '_id',
                    as: 'categoryDoc',
                },
            },
            { $unwind: { path: '$categoryDoc', preserveNullAndEmptyArrays: true } },
            {
                $group: {
                    _id: { $ifNull: ['$categoryDoc.name', 'Uncategorized'] },
                    productCount: { $sum: 1 },
                    totalSales: { $sum: '$totalSales' },
                },
            },
            {
                $project: {
                    _id: 0,
                    category: '$_id',
                    productCount: 1,
                    totalSales: 1,
                },
            },
            { $sort: { totalSales: -1, productCount: -1 } },
        ]),
        ProductModel.aggregate([
            { $match: { sellerId, status: 'approved' } },
            { $sort: { totalSales: -1, averageRating: -1 } },
            { $limit: 5 },
            {
                $project: {
                    _id: 1,
                    name: 1,
                    slug: 1,
                    price: 1,
                    totalSales: 1,
                    averageRating: 1,
                    reviewCount: 1,
                },
            },
        ]),
    ]);
    return {
        totals: {
            totalSales: salesTotals[0]?.totalSales || 0,
            grossRevenue: round2(salesTotals[0]?.grossRevenue || 0),
            platformCommission: round2(salesTotals[0]?.platformCommission || 0),
            netEarnings: round2(salesTotals[0]?.netEarnings || 0),
            totalProducts: productSummary[0]?.totalProducts || 0,
            approvedProducts: productSummary[0]?.approvedProducts || 0,
            pendingProducts: productSummary[0]?.pendingProducts || 0,
            averageRating: round2(productSummary[0]?.averageRating || 0),
            totalReviews: productSummary[0]?.totalReviews || 0,
        },
        monthlySalesRevenue,
        categoryDistribution,
        bestSellers,
    };
}
/**
 * Admin Platform-Wide Analytics (Aggregation Pipelines)
 */
export async function getAdminStats() {
    const [userCounts, productCounts, orderTotals, monthlySalesRevenue, categoryDistribution, registrationsPerMonth, bestSellingProducts, bestSellers, reviewStats,] = await Promise.all([
        UserModel.aggregate([
            {
                $group: {
                    _id: '$role',
                    count: { $sum: 1 },
                    blocked: { $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] } },
                },
            },
        ]),
        ProductModel.aggregate([
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 },
                },
            },
        ]),
        OrderModel.aggregate([
            { $match: { status: 'paid' } },
            {
                $group: {
                    _id: null,
                    paidOrders: { $sum: 1 },
                    totalRevenue: { $sum: '$totalAmount' },
                    totalItemsSold: { $sum: { $size: '$items' } },
                },
            },
        ]),
        OrderModel.aggregate([
            { $match: { status: 'paid' } },
            {
                $group: {
                    _id: {
                        year: { $year: { $ifNull: ['$paidAt', '$createdAt'] } },
                        month: { $month: { $ifNull: ['$paidAt', '$createdAt'] } },
                    },
                    orders: { $sum: 1 },
                    revenue: { $sum: '$totalAmount' },
                },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
                $project: {
                    _id: 0,
                    month: {
                        $concat: [
                            { $toString: '$_id.year' },
                            '-',
                            {
                                $cond: [
                                    { $lt: ['$_id.month', 10] },
                                    { $concat: ['0', { $toString: '$_id.month' }] },
                                    { $toString: '$_id.month' },
                                ],
                            },
                        ],
                    },
                    orders: 1,
                    revenue: { $round: ['$revenue', 2] },
                    platformCommission: { $round: [{ $multiply: ['$revenue', 0.1] }, 2] },
                },
            },
        ]),
        ProductModel.aggregate([
            { $match: { status: 'approved' } },
            {
                $lookup: {
                    from: 'categories',
                    localField: 'category',
                    foreignField: '_id',
                    as: 'categoryDoc',
                },
            },
            { $unwind: { path: '$categoryDoc', preserveNullAndEmptyArrays: true } },
            {
                $group: {
                    _id: { $ifNull: ['$categoryDoc.name', 'Uncategorized'] },
                    productCount: { $sum: 1 },
                    totalSales: { $sum: '$totalSales' },
                },
            },
            {
                $project: {
                    _id: 0,
                    category: '$_id',
                    productCount: 1,
                    totalSales: 1,
                },
            },
            { $sort: { productCount: -1 } },
        ]),
        UserModel.aggregate([
            {
                $group: {
                    _id: {
                        year: { $year: '$createdAt' },
                        month: { $month: '$createdAt' },
                    },
                    registrations: { $sum: 1 },
                },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
                $project: {
                    _id: 0,
                    month: {
                        $concat: [
                            { $toString: '$_id.year' },
                            '-',
                            {
                                $cond: [
                                    { $lt: ['$_id.month', 10] },
                                    { $concat: ['0', { $toString: '$_id.month' }] },
                                    { $toString: '$_id.month' },
                                ],
                            },
                        ],
                    },
                    registrations: 1,
                },
            },
        ]),
        ProductModel.aggregate([
            { $match: { status: 'approved' } },
            { $sort: { totalSales: -1, averageRating: -1 } },
            { $limit: 5 },
            {
                $lookup: {
                    from: 'users',
                    localField: 'sellerId',
                    foreignField: '_id',
                    as: 'seller',
                },
            },
            { $unwind: { path: '$seller', preserveNullAndEmptyArrays: true } },
            {
                $project: {
                    _id: 1,
                    name: 1,
                    slug: 1,
                    price: 1,
                    totalSales: 1,
                    averageRating: 1,
                    sellerName: '$seller.name',
                },
            },
        ]),
        OrderModel.aggregate([
            { $match: { status: 'paid' } },
            { $unwind: '$items' },
            {
                $group: {
                    _id: '$items.sellerId',
                    totalSales: { $sum: 1 },
                    grossRevenue: { $sum: { $add: ['$items.commissionAmount', '$items.sellerNetAmount'] } },
                    netEarnings: { $sum: '$items.sellerNetAmount' },
                },
            },
            { $sort: { grossRevenue: -1, totalSales: -1 } },
            { $limit: 5 },
            {
                $lookup: {
                    from: 'users',
                    localField: '_id',
                    foreignField: '_id',
                    as: 'seller',
                },
            },
            { $unwind: { path: '$seller', preserveNullAndEmptyArrays: true } },
            {
                $project: {
                    _id: 0,
                    sellerId: '$_id',
                    name: '$seller.name',
                    email: '$seller.email',
                    storeName: '$seller.sellerApplication.storeName',
                    totalSales: 1,
                    grossRevenue: { $round: ['$grossRevenue', 2] },
                    netEarnings: { $round: ['$netEarnings', 2] },
                },
            },
        ]),
        ReviewModel.aggregate([
            { $match: { isRemoved: false } },
            {
                $group: {
                    _id: null,
                    totalReviews: { $sum: 1 },
                    averageRating: { $avg: '$rating' },
                },
            },
        ]),
    ]);
    const totalUsers = userCounts.reduce((acc, u) => acc + u.count, 0);
    const totalSellers = userCounts.find((u) => u._id === 'seller')?.count || 0;
    const totalBuyers = userCounts.find((u) => u._id === 'buyer')?.count || 0;
    const totalAdmins = userCounts.find((u) => u._id === 'admin')?.count || 0;
    const blockedUsers = userCounts.reduce((acc, u) => acc + u.blocked, 0);
    const totalProducts = productCounts.reduce((acc, p) => acc + p.count, 0);
    const approvedProducts = productCounts.find((p) => p._id === 'approved')?.count || 0;
    const pendingProducts = productCounts.find((p) => p._id === 'pending')?.count || 0;
    const totalRevenue = round2(orderTotals[0]?.totalRevenue || 0);
    return {
        totals: {
            totalUsers,
            totalBuyers,
            totalSellers,
            totalAdmins,
            blockedUsers,
            totalProducts,
            approvedProducts,
            pendingProducts,
            paidOrders: orderTotals[0]?.paidOrders || 0,
            totalItemsSold: orderTotals[0]?.totalItemsSold || 0,
            totalRevenue,
            platformCommission: round2(totalRevenue * 0.1),
            totalReviews: reviewStats[0]?.totalReviews || 0,
            averageRating: round2(reviewStats[0]?.averageRating || 0),
        },
        monthlySalesRevenue,
        categoryDistribution,
        registrationsPerMonth,
        bestSellingProducts,
        bestSellers,
    };
}
