import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { maybeUploadProductAssets, privateFileUpload } from '../../utils/fileStorage.js';
import { verifySeller, verifyToken } from '../auth/auth.middleware.js';
import { verifyProductOwnership } from '../products/product.middleware.js';
import { createSellerProductController, deleteSellerProductController, getSellerEarningsController, getSellerProductByIdController, getSellerProductsController, getSellerProfileController, getSellerReviewsController, getSellerSalesController, updateSellerProductController, updateSellerProfileController, uploadPrivateProductFileController, } from './seller.controller.js';
import { createProductSchema, sellerProductIdParamSchema, updateProductSchema, updateSellerProfileSchema, } from './seller.validation.js';
const router = Router();
// All seller routes require valid token + active seller role
router.use(verifyToken, verifySeller);
// Private file upload (returns opaque fileKey)
router.post('/upload-file', privateFileUpload.single('file'), uploadPrivateProductFileController);
// Own product CRUD
router.get('/products', getSellerProductsController);
router.post('/products', maybeUploadProductAssets, createSellerProductController);
router.get('/products/:id', validate({ params: sellerProductIdParamSchema }), verifyProductOwnership, getSellerProductByIdController);
router.patch('/products/:id', validate({ params: sellerProductIdParamSchema, body: updateProductSchema }), verifyProductOwnership, updateSellerProductController);
router.delete('/products/:id', validate({ params: sellerProductIdParamSchema }), verifyProductOwnership, deleteSellerProductController);
// Sales, earnings (10% commission / 90% net, paid orders only), and reviews
router.get('/sales', getSellerSalesController);
router.get('/earnings', getSellerEarningsController);
router.get('/reviews', getSellerReviewsController);
// Seller profile
router.get('/profile', getSellerProfileController);
router.patch('/profile', validate({ body: updateSellerProfileSchema }), updateSellerProfileController);
export const sellerRoutes = router;
