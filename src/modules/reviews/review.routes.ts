import { Router } from 'express';
import { validate } from '../../middlewares/validate';
import { verifyToken } from '../auth/auth.middleware';
import {
  createReviewController,
  deleteReviewController,
  getLatestReviewsController,
  getMyReviewsController,
  getProductReviewsController,
  updateReviewController,
} from './review.controller';
import { verifyReviewOwnership } from './review.middleware';
import {
  createReviewSchema,
  reviewIdParamSchema,
  reviewProductIdParamSchema,
  updateReviewSchema,
} from './review.validation';

const router = Router();

// Public
router.get('/latest', getLatestReviewsController);
router.get(
  '/product/:productId',
  validate({ params: reviewProductIdParamSchema }),
  getProductReviewsController
);

// Authenticated buyer review CRUD
router.get('/my', verifyToken, getMyReviewsController);
router.post('/', verifyToken, validate({ body: createReviewSchema }), createReviewController);
router.patch(
  '/:id',
  verifyToken,
  validate({ params: reviewIdParamSchema, body: updateReviewSchema }),
  verifyReviewOwnership,
  updateReviewController
);
router.delete(
  '/:id',
  verifyToken,
  validate({ params: reviewIdParamSchema }),
  verifyReviewOwnership,
  deleteReviewController
);

export const reviewRoutes = router;
