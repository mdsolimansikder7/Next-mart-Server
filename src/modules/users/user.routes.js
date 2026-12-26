import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { verifyBuyer, verifyToken } from '../auth/auth.middleware.js';
import { addToWishlistController, applyForSellerController, getFeaturedCreatorsController, getProfileController, getSellerApplicationController, getWishlistController, removeFromWishlistController, updateProfileController, } from './user.controller.js';
import { sellerApplicationSchema, updateProfileSchema, wishlistProductParamSchema, } from './user.validation.js';
const userRouter = Router();
// Profile (authenticated, whitelisted fields only)
userRouter.get('/profile', verifyToken, getProfileController);
userRouter.patch('/profile', verifyToken, validate({ body: updateProfileSchema }), updateProfileController);
// Wishlist (authenticated)
userRouter.get('/wishlist', verifyToken, getWishlistController);
userRouter.post('/wishlist/:productId', verifyToken, validate({ params: wishlistProductParamSchema }), addToWishlistController);
userRouter.delete('/wishlist/:productId', verifyToken, validate({ params: wishlistProductParamSchema }), removeFromWishlistController);
// Buyer seller application
userRouter.post('/seller-application', verifyToken, verifyBuyer, validate({ body: sellerApplicationSchema }), applyForSellerController);
userRouter.get('/seller-application', verifyToken, getSellerApplicationController);
const creatorsRouter = Router();
creatorsRouter.get('/featured', getFeaturedCreatorsController);
export { userRouter as userRoutes, creatorsRouter as creatorRoutes };
