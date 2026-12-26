import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { verifyAdmin, verifyToken } from '../auth/auth.middleware.js';
import { adminApproveProductController, adminApproveSellerApplicationController, adminArchiveProductController, adminChangeUserRoleController, adminChangeUserStatusController, adminCreateCouponController, adminDeleteCouponController, adminDeleteProductController, adminListCouponsController, adminListOrdersController, adminListPaymentsController, adminListProductsController, adminListReviewsController, adminListSellerApplicationsController, adminListUsersController, adminModerateProductController, adminModerateSellerApplicationController, adminRejectProductController, adminRejectSellerApplicationController, adminRemoveReviewController, adminToggleFeaturedController, adminUpdateCouponController, adminUpdateUserController, } from './admin.controller.js';
import { adminIdParamSchema, changeUserRoleSchema, changeUserStatusSchema, couponCodeParamSchema, createCouponSchema, moderateProductSchema, moderateSellerApplicationSchema, rejectionReasonSchema, toggleFeaturedSchema, updateCouponSchema, updateUserSchema, } from './admin.validation.js';
const router = Router();
// All admin routes strictly require valid token + active admin role
router.use(verifyToken, verifyAdmin);
// Users
router.get('/users', adminListUsersController);
router.patch('/users/:id', validate({ params: adminIdParamSchema, body: updateUserSchema }), adminUpdateUserController);
router.patch('/users/:id/role', validate({ params: adminIdParamSchema, body: changeUserRoleSchema }), adminChangeUserRoleController);
router.patch('/users/:id/status', validate({ params: adminIdParamSchema, body: changeUserStatusSchema }), adminChangeUserStatusController);
// Seller applications
router.get('/seller-applications', adminListSellerApplicationsController);
router.patch('/seller-applications/:id', validate({ params: adminIdParamSchema, body: moderateSellerApplicationSchema }), adminModerateSellerApplicationController);
router.patch('/seller-applications/:id/approve', validate({ params: adminIdParamSchema }), adminApproveSellerApplicationController);
router.patch('/seller-applications/:id/reject', validate({ params: adminIdParamSchema, body: rejectionReasonSchema }), adminRejectSellerApplicationController);
// Products moderation
router.get('/products', adminListProductsController);
router.patch('/products/:id', validate({ params: adminIdParamSchema, body: moderateProductSchema }), adminModerateProductController);
router.patch('/products/:id/approve', validate({ params: adminIdParamSchema }), adminApproveProductController);
router.patch('/products/:id/reject', validate({ params: adminIdParamSchema, body: rejectionReasonSchema }), adminRejectProductController);
router.patch('/products/:id/archive', validate({ params: adminIdParamSchema }), adminArchiveProductController);
router.patch('/products/:id/featured', validate({ params: adminIdParamSchema, body: toggleFeaturedSchema }), adminToggleFeaturedController);
router.delete('/products/:id', validate({ params: adminIdParamSchema }), adminDeleteProductController);
// Orders & Payments (read-only; admin can never manually mark orders as paid)
router.get('/orders', adminListOrdersController);
router.get('/payments', adminListPaymentsController);
// Reviews moderation
router.get('/reviews', adminListReviewsController);
router.patch('/reviews/:id/remove', validate({ params: adminIdParamSchema, body: rejectionReasonSchema }), adminRemoveReviewController);
router.delete('/reviews/:id', validate({ params: adminIdParamSchema, body: rejectionReasonSchema }), adminRemoveReviewController);
// Coupons CRUD
router.get('/coupons', adminListCouponsController);
router.post('/coupons', validate({ body: createCouponSchema }), adminCreateCouponController);
router.patch('/coupons/:code', validate({ params: couponCodeParamSchema, body: updateCouponSchema }), adminUpdateCouponController);
router.delete('/coupons/:code', validate({ params: couponCodeParamSchema }), adminDeleteCouponController);
export const adminRoutes = router;
