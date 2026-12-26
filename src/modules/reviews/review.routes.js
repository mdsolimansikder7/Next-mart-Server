import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { verifyToken } from '../auth/auth.middleware.js';
import { createReviewController, deleteReviewController, getEligibleProductsController, getLatestReviewsController, getMyReviewsController, getProductReviewsController, updateReviewController, } from './review.controller.js';
import { verifyReviewOwnership } from './review.middleware.js';
import { createReviewSchema, reviewIdParamSchema, reviewProductIdParamSchema, updateReviewSchema, } from './review.validation.js';
const router = Router();
// Public
router.get('/latest', getLatestReviewsController);
router.get('/product/:productId', validate({ params: reviewProductIdParamSchema }), getProductReviewsController);
// Authenticated buyer review CRUD
router.get('/my', verifyToken, getMyReviewsController);
router.get('/eligible-products', verifyToken, getEligibleProductsController);
router.post('/', verifyToken, validate({ body: createReviewSchema }), createReviewController);
router.patch('/:id', verifyToken, validate({ params: reviewIdParamSchema, body: updateReviewSchema }), verifyReviewOwnership, updateReviewController);
router.delete('/:id', verifyToken, validate({ params: reviewIdParamSchema }), verifyReviewOwnership, deleteReviewController);
export const reviewRoutes = router;
