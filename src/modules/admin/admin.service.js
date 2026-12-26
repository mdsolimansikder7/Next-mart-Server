import { Types } from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { OrderModel } from '../orders/order.model.js';
import { PaymentModel } from '../payments/payment.model.js';
import { ProductModel } from '../products/product.model.js';
import { ReviewModel } from '../reviews/review.model.js';
import { recalculateProductRating } from '../reviews/review.service.js';
import { UserModel } from '../users/user.model.js';
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
async function ensureNotLastActiveAdmin(targetUser) {
    if (targetUser.role === 'admin' && targetUser.status === 'active') {
        const activeAdminCount = await UserModel.countDocuments({
            role: 'admin',
            status: 'active',
        });
        if (activeAdminCount <= 1) {
            throw new AppError('Cannot demote or block the last active admin account', 400, { code: 'LAST_ACTIVE_ADMIN' });
        }
    }
}
// ==================== USERS ====================
export async function adminListUsers(pagination, filters) {
    const query = {};
    if (filters.role && ['buyer', 'seller', 'admin'].includes(filters.role)) {
        query.role = filters.role;
    }
    if (filters.status && ['active', 'blocked'].includes(filters.status)) {
        query.status = filters.status;
    }
    if (filters.search?.trim()) {
        const regex = new RegExp(escapeRegex(filters.search.trim()), 'i');
        query.$or = [{ name: regex }, { email: regex }];
    }
    const [data, total] = await Promise.all([
        UserModel.find(query)
            .select('-managedCoupons')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        UserModel.countDocuments(query),
    ]);
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
export async function adminChangeUserRole(actingAdminId, targetUserId, newRole) {
    if (actingAdminId.toString() === targetUserId) {
        throw new AppError('You cannot change your own role', 403, { code: 'SELF_ROLE_CHANGE_FORBIDDEN' });
    }
    const targetUser = await UserModel.findById(targetUserId);
    if (!targetUser) {
        throw new AppError('User not found', 404);
    }
    if (targetUser.role === 'admin' && newRole !== 'admin') {
        await ensureNotLastActiveAdmin(targetUser);
    }
    targetUser.role = newRole;
    if (newRole === 'seller' && targetUser.sellerApplication.status === 'pending') {
        targetUser.sellerApplication.status = 'approved';
        targetUser.sellerApplication.reviewedAt = new Date();
        targetUser.sellerApplication.reviewedBy = actingAdminId;
    }
    await targetUser.save();
    return UserModel.findById(targetUser._id).select('-managedCoupons').lean();
}
export async function adminChangeUserStatus(actingAdminId, targetUserId, newStatus) {
    if (actingAdminId.toString() === targetUserId) {
        throw new AppError('You cannot change your own account status', 403, {
            code: 'SELF_STATUS_CHANGE_FORBIDDEN',
        });
    }
    const targetUser = await UserModel.findById(targetUserId);
    if (!targetUser) {
        throw new AppError('User not found', 404);
    }
    if (newStatus === 'blocked') {
        await ensureNotLastActiveAdmin(targetUser);
    }
    targetUser.status = newStatus;
    await targetUser.save();
    return UserModel.findById(targetUser._id).select('-managedCoupons').lean();
}
// ==================== SELLER APPLICATIONS ====================
export async function adminListSellerApplications(pagination, filters = {}) {
    const status = typeof filters === 'string' ? filters : filters?.status;
    const search = typeof filters === 'object' && filters ? filters.search : undefined;
    const query = {};
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
        query['sellerApplication.status'] = status;
    }
    else {
        query['sellerApplication.status'] = { $in: ['pending', 'approved', 'rejected'] };
    }
    if (search?.trim()) {
        const regex = new RegExp(escapeRegex(search.trim()), 'i');
        query.$or = [
            { name: regex },
            { email: regex },
            { 'sellerApplication.storeName': regex },
            { 'sellerApplication.portfolioUrl': regex },
        ];
    }
    const [rawUsers, total] = await Promise.all([
        UserModel.find(query)
            .select('name email avatar role status sellerApplication createdAt')
            .sort({ 'sellerApplication.appliedAt': -1, createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        UserModel.countDocuments(query),
    ]);
    const data = rawUsers.map((user) => {
        const app = user.sellerApplication || {};
        return {
            _id: user._id,
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            avatar: user.avatar,
            role: user.role,
            userStatus: user.status,
            status: app.status || 'pending',
            storeName: app.storeName || '',
            portfolioUrl: app.portfolioUrl || '',
            bio: app.bio || '',
            skills: app.skills || [],
            appliedAt: app.appliedAt || user.createdAt,
            reviewedAt: app.reviewedAt,
            rejectionReason: app.rejectionReason,
            createdAt: app.appliedAt || user.createdAt,
            sellerApplication: app,
        };
    });
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
export async function adminApproveSellerApplication(actingAdminId, applicantUserId) {
    const user = await UserModel.findById(applicantUserId);
    if (!user) {
        throw new AppError('Applicant user not found', 404);
    }
    if (user.sellerApplication.status !== 'pending') {
        throw new AppError('User does not have a pending seller application', 400);
    }
    user.role = 'seller';
    user.sellerApplication.status = 'approved';
    user.sellerApplication.reviewedAt = new Date();
    user.sellerApplication.reviewedBy = actingAdminId;
    user.sellerApplication.rejectionReason = undefined;
    user.verification.isVerifiedCreator = true;
    await user.save();
    return UserModel.findById(user._id).select('-managedCoupons').lean();
}
export async function adminRejectSellerApplication(actingAdminId, applicantUserId, reason) {
    const user = await UserModel.findById(applicantUserId);
    if (!user) {
        throw new AppError('Applicant user not found', 404);
    }
    if (user.sellerApplication.status !== 'pending') {
        throw new AppError('User does not have a pending seller application', 400);
    }
    user.sellerApplication.status = 'rejected';
    user.sellerApplication.reviewedAt = new Date();
    user.sellerApplication.reviewedBy = actingAdminId;
    user.sellerApplication.rejectionReason = reason;
    await user.save();
    return UserModel.findById(user._id).select('-managedCoupons').lean();
}
// ==================== PRODUCTS ====================
export async function adminListProducts(pagination, filters) {
    const query = {};
    if (filters.status && ['pending', 'approved', 'rejected', 'archived'].includes(filters.status)) {
        query.status = filters.status;
    }
    if (filters.category && Types.ObjectId.isValid(filters.category)) {
        query.category = new Types.ObjectId(filters.category);
    }
    if (filters.search?.trim()) {
        const regex = new RegExp(escapeRegex(filters.search.trim()), 'i');
        query.$or = [{ name: regex }, { description: regex }, { tags: regex }];
    }
    const [rawData, total] = await Promise.all([
        ProductModel.find(query)
            .select('-fileKey')
            .populate('category', 'name slug')
            .populate('sellerId', 'name email sellerApplication.storeName')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        ProductModel.countDocuments(query),
    ]);
    const data = rawData.map((prod) => ({
        ...prod,
        id: prod._id.toString(),
        sellerName: typeof prod.sellerId === 'object' && prod.sellerId
            ? prod.sellerId.name || prod.sellerId.sellerApplication?.storeName || ''
            : '',
    }));
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
export async function adminApproveProduct(productId) {
    const product = await ProductModel.findByIdAndUpdate(productId, { $set: { status: 'approved' }, $unset: { rejectionReason: 1 } }, { new: true })
        .select('-fileKey')
        .lean();
    if (!product) {
        throw new AppError('Product not found', 404);
    }
    return product;
}
export async function adminRejectProduct(productId, reason) {
    const product = await ProductModel.findByIdAndUpdate(productId, { $set: { status: 'rejected', rejectionReason: reason, isFeatured: false } }, { new: true })
        .select('-fileKey')
        .lean();
    if (!product) {
        throw new AppError('Product not found', 404);
    }
    return product;
}
export async function adminArchiveProduct(productId) {
    const product = await ProductModel.findByIdAndUpdate(productId, { $set: { status: 'archived', isFeatured: false } }, { new: true })
        .select('-fileKey')
        .lean();
    if (!product) {
        throw new AppError('Product not found', 404);
    }
    return product;
}
export async function adminDeleteProduct(productId) {
    const product = await ProductModel.findByIdAndDelete(productId).select('-fileKey').lean();
    if (!product) {
        throw new AppError('Product not found', 404);
    }
    return product;
}
export async function adminToggleProductFeatured(productId, isFeatured) {
    const product = await ProductModel.findById(productId).select('-fileKey');
    if (!product) {
        throw new AppError('Product not found', 404);
    }
    if (isFeatured && product.status !== 'approved') {
        throw new AppError('Only approved products can be featured', 400);
    }
    product.isFeatured = isFeatured;
    await product.save();
    return product;
}
// ==================== ORDERS (READ-ONLY — NEVER MANUALLY MARK PAID) ====================
export async function adminListOrders(pagination, filters) {
    const query = {};
    if (filters.status && ['pending', 'paid', 'failed', 'expired', 'cancelled'].includes(filters.status)) {
        query.status = filters.status;
    }
    if (filters.search?.trim()) {
        const term = filters.search.trim();
        const regex = new RegExp(escapeRegex(term), 'i');
        const orClauses = [
            { orderNumber: regex },
            { buyerEmail: regex },
        ];
        if (Types.ObjectId.isValid(term)) {
            orClauses.push({ _id: new Types.ObjectId(term) });
        }
        query.$or = orClauses;
    }
    const [rawData, total] = await Promise.all([
        OrderModel.find(query)
            .select('-items.fileKey')
            .populate('buyerId', 'name email')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        OrderModel.countDocuments(query),
    ]);
    const data = rawData.map((ord) => ({
        ...ord,
        id: ord._id.toString(),
        buyerName: typeof ord.buyerId === 'object' && ord.buyerId?.name ? ord.buyerId.name : ord.buyerEmail || '',
        total: ord.totalAmount,
        productName: (ord.items || []).map((i) => i.name).filter(Boolean).join(', '),
    }));
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
// ==================== PAYMENTS (SAFE SUMMARY ONLY) ====================
export async function adminListPayments(pagination, filters) {
    const query = {};
    if (filters.status &&
        ['pending', 'succeeded', 'failed', 'expired', 'cancelled', 'refunded'].includes(filters.status)) {
        query.status = filters.status;
    }
    if (filters.search?.trim()) {
        const regex = new RegExp(escapeRegex(filters.search.trim()), 'i');
        query.$or = [{ transactionId: regex }, { stripeSessionId: regex }];
    }
    const [rawData, total] = await Promise.all([
        PaymentModel.find(query)
            .select('orderId buyerId transactionId amount currency status provider paymentMethodType failureReason paidAt createdAt')
            .populate('buyerId', 'name email')
            .populate('orderId', 'orderNumber status totalAmount')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        PaymentModel.countDocuments(query),
    ]);
    const data = rawData.map((pay) => ({
        ...pay,
        id: pay._id.toString(),
        paymentId: pay.transactionId,
        orderNumber: typeof pay.orderId === 'object' && pay.orderId?.orderNumber ? pay.orderId.orderNumber : '',
        buyerName: typeof pay.buyerId === 'object' && pay.buyerId?.name ? pay.buyerId.name : '',
    }));
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
// ==================== REVIEWS MODERATION ====================
export async function adminListReviews(pagination, filters) {
    const query = {};
    if (filters.isRemoved === 'true')
        query.isRemoved = true;
    if (filters.isRemoved === 'false')
        query.isRemoved = false;
    if (filters.productId && Types.ObjectId.isValid(filters.productId)) {
        query.productId = new Types.ObjectId(filters.productId);
    }
    const [rawData, total] = await Promise.all([
        ReviewModel.find(query)
            .populate('userId', 'name email')
            .populate('productId', 'name slug')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        ReviewModel.countDocuments(query),
    ]);
    const data = rawData.map((rev) => ({
        ...rev,
        id: rev._id.toString(),
        productName: typeof rev.productId === 'object' && rev.productId?.name ? rev.productId.name : '',
        buyerName: typeof rev.userId === 'object' && rev.userId?.name ? rev.userId.name : '',
    }));
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
export async function adminRemoveReview(actingAdminId, reviewId, reason) {
    const review = await ReviewModel.findById(reviewId);
    if (!review) {
        throw new AppError('Review not found', 404);
    }
    if (review.isRemoved) {
        throw new AppError('Review is already removed', 400);
    }
    review.isRemoved = true;
    review.removalReason = reason;
    review.removedBy = actingAdminId;
    review.removedAt = new Date();
    await review.save();
    await recalculateProductRating(review.productId);
    return review;
}
// ==================== COUPONS (EMBEDDED IN USERS TO MAINTAIN EXACTLY 6 COLLECTIONS) ====================
export async function adminListCoupons() {
    return UserModel.aggregate([
        { $match: { 'managedCoupons.0': { $exists: true } } },
        { $unwind: '$managedCoupons' },
        {
            $project: {
                _id: 0,
                code: '$managedCoupons.code',
                discountType: '$managedCoupons.discountType',
                discountValue: '$managedCoupons.discountValue',
                minOrderAmount: '$managedCoupons.minOrderAmount',
                maxDiscountAmount: '$managedCoupons.maxDiscountAmount',
                usageLimit: '$managedCoupons.usageLimit',
                usedCount: '$managedCoupons.usedCount',
                isActive: '$managedCoupons.isActive',
                expiresAt: '$managedCoupons.expiresAt',
                createdAt: '$managedCoupons.createdAt',
                updatedAt: '$managedCoupons.updatedAt',
                createdBy: { _id: '$_id', name: '$name', email: '$email' },
            },
        },
        { $sort: { createdAt: -1 } },
    ]);
}
export async function adminCreateCoupon(actingAdminId, input) {
    const normalizedCode = input.code.toUpperCase().trim();
    const existing = await UserModel.findOne({ 'managedCoupons.code': normalizedCode }).select('_id');
    if (existing) {
        throw new AppError(`Coupon code "${normalizedCode}" already exists`, 409);
    }
    const now = new Date();
    const couponDoc = {
        code: normalizedCode,
        discountType: input.discountType,
        discountValue: input.discountValue,
        minOrderAmount: input.minOrderAmount ?? 0,
        maxDiscountAmount: input.maxDiscountAmount,
        usageLimit: input.usageLimit,
        usedCount: 0,
        isActive: input.isActive ?? true,
        expiresAt: input.expiresAt,
        createdAt: now,
        updatedAt: now,
    };
    await UserModel.findByIdAndUpdate(actingAdminId, {
        $push: { managedCoupons: couponDoc },
    });
    return couponDoc;
}
export async function adminUpdateCoupon(code, input) {
    const normalizedCode = code.toUpperCase().trim();
    const owner = await UserModel.findOne({ 'managedCoupons.code': normalizedCode });
    if (!owner) {
        throw new AppError(`Coupon "${normalizedCode}" not found`, 404);
    }
    const coupon = owner.managedCoupons.find((c) => c.code === normalizedCode);
    if (!coupon) {
        throw new AppError(`Coupon "${normalizedCode}" not found`, 404);
    }
    if (input.discountType !== undefined)
        coupon.discountType = input.discountType;
    if (input.discountValue !== undefined)
        coupon.discountValue = input.discountValue;
    if (input.minOrderAmount !== undefined)
        coupon.minOrderAmount = input.minOrderAmount;
    if (input.maxDiscountAmount !== undefined) {
        coupon.maxDiscountAmount = input.maxDiscountAmount ?? undefined;
    }
    if (input.usageLimit !== undefined) {
        coupon.usageLimit = input.usageLimit ?? undefined;
    }
    if (input.isActive !== undefined)
        coupon.isActive = input.isActive;
    if (input.expiresAt !== undefined) {
        coupon.expiresAt = input.expiresAt ?? undefined;
    }
    coupon.updatedAt = new Date();
    await owner.save();
    return coupon;
}
export async function adminDeleteCoupon(code) {
    const normalizedCode = code.toUpperCase().trim();
    const result = await UserModel.updateOne({ 'managedCoupons.code': normalizedCode }, { $pull: { managedCoupons: { code: normalizedCode } } });
    if (result.modifiedCount === 0) {
        throw new AppError(`Coupon "${normalizedCode}" not found`, 404);
    }
    return { code: normalizedCode, deleted: true };
}
