import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { adminApproveProduct, adminApproveSellerApplication, adminArchiveProduct, adminChangeUserRole, adminChangeUserStatus, adminCreateCoupon, adminDeleteCoupon, adminDeleteProduct, adminListCoupons, adminListOrders, adminListPayments, adminListProducts, adminListReviews, adminListSellerApplications, adminListUsers, adminRejectProduct, adminRejectSellerApplication, adminRemoveReview, adminToggleProductFeatured, adminUpdateCoupon, } from './admin.service.js';
// Users
export const adminListUsersController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await adminListUsers(pagination, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        role: typeof req.query.role === 'string' ? req.query.role : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    return sendPaginated(res, result);
});
export const adminChangeUserRoleController = asyncHandler(async (req, res) => {
    const user = await adminChangeUserRole(req.user._id, req.params.id, req.body.role);
    return sendSuccess(res, user, { message: 'User role updated successfully' });
});
export const adminChangeUserStatusController = asyncHandler(async (req, res) => {
    const user = await adminChangeUserStatus(req.user._id, req.params.id, req.body.status);
    return sendSuccess(res, user, { message: `User status updated to ${req.body.status}` });
});
export const adminUpdateUserController = asyncHandler(async (req, res) => {
    let user;
    if (req.body.role) {
        user = await adminChangeUserRole(req.user._id, req.params.id, req.body.role);
    }
    if (req.body.status) {
        user = await adminChangeUserStatus(req.user._id, req.params.id, req.body.status);
    }
    return sendSuccess(res, user, { message: 'User updated successfully' });
});
// Seller applications
export const adminListSellerApplicationsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await adminListSellerApplications(pagination, {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    return sendPaginated(res, result);
});
export const adminModerateSellerApplicationController = asyncHandler(async (req, res) => {
    if (req.body.status === 'approved') {
        const user = await adminApproveSellerApplication(req.user._id, req.params.id);
        return sendSuccess(res, user, { message: 'Seller application approved; user promoted to seller' });
    }
    const user = await adminRejectSellerApplication(req.user._id, req.params.id, req.body.reason);
    return sendSuccess(res, user, { message: 'Seller application rejected' });
});
export const adminApproveSellerApplicationController = asyncHandler(async (req, res) => {
    const user = await adminApproveSellerApplication(req.user._id, req.params.id);
    return sendSuccess(res, user, { message: 'Seller application approved; user promoted to seller' });
});
export const adminRejectSellerApplicationController = asyncHandler(async (req, res) => {
    const user = await adminRejectSellerApplication(req.user._id, req.params.id, req.body.reason);
    return sendSuccess(res, user, { message: 'Seller application rejected' });
});
// Products
export const adminListProductsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await adminListProducts(pagination, {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
    });
    return sendPaginated(res, result);
});
export const adminApproveProductController = asyncHandler(async (req, res) => {
    const product = await adminApproveProduct(req.params.id);
    return sendSuccess(res, product, { message: 'Product approved' });
});
export const adminModerateProductController = asyncHandler(async (req, res) => {
    if (req.body.status === 'approved') {
        const product = await adminApproveProduct(req.params.id);
        return sendSuccess(res, product, { message: 'Product approved' });
    }
    if (req.body.status === 'archived') {
        const product = await adminArchiveProduct(req.params.id);
        return sendSuccess(res, product, { message: 'Product archived' });
    }
    const product = await adminRejectProduct(req.params.id, req.body.reason);
    return sendSuccess(res, product, { message: 'Product rejected' });
});
export const adminRejectProductController = asyncHandler(async (req, res) => {
    const product = await adminRejectProduct(req.params.id, req.body.reason);
    return sendSuccess(res, product, { message: 'Product rejected' });
});
export const adminArchiveProductController = asyncHandler(async (req, res) => {
    const product = await adminArchiveProduct(req.params.id);
    return sendSuccess(res, product, { message: 'Product archived' });
});
export const adminDeleteProductController = asyncHandler(async (req, res) => {
    await adminDeleteProduct(req.params.id);
    return sendSuccess(res, null, { message: 'Product deleted' });
});
export const adminToggleFeaturedController = asyncHandler(async (req, res) => {
    const product = await adminToggleProductFeatured(req.params.id, req.body.isFeatured);
    return sendSuccess(res, product, { message: 'Product featured status updated' });
});
// Orders & Payments
export const adminListOrdersController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await adminListOrders(pagination, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    return sendPaginated(res, result);
});
export const adminListPaymentsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await adminListPayments(pagination, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    return sendPaginated(res, result);
});
// Reviews
export const adminListReviewsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await adminListReviews(pagination, {
        isRemoved: typeof req.query.isRemoved === 'string' ? req.query.isRemoved : undefined,
        productId: typeof req.query.productId === 'string' ? req.query.productId : undefined,
    });
    return sendPaginated(res, result);
});
export const adminRemoveReviewController = asyncHandler(async (req, res) => {
    const review = await adminRemoveReview(req.user._id, req.params.id, req.body.reason);
    return sendSuccess(res, review, { message: 'Review removed with reason' });
});
// Coupons
export const adminListCouponsController = asyncHandler(async (_req, res) => {
    const coupons = await adminListCoupons();
    return sendSuccess(res, coupons);
});
export const adminCreateCouponController = asyncHandler(async (req, res) => {
    const coupon = await adminCreateCoupon(req.user._id, req.body);
    return sendSuccess(res, coupon, { statusCode: 201, message: 'Coupon created' });
});
export const adminUpdateCouponController = asyncHandler(async (req, res) => {
    const coupon = await adminUpdateCoupon(req.params.code, req.body);
    return sendSuccess(res, coupon, { message: 'Coupon updated' });
});
export const adminDeleteCouponController = asyncHandler(async (req, res) => {
    const result = await adminDeleteCoupon(req.params.code);
    return sendSuccess(res, result, { message: 'Coupon deleted' });
});
