import { Router } from 'express';
import { strictRateLimiter } from '../../middlewares/rateLimiter';
import { validate } from '../../middlewares/validate';
import { verifyToken } from '../auth/auth.middleware';
import {
  createCheckoutSessionController,
  previewCartController,
} from './payment.controller';
import { createCheckoutSessionSchema } from './payment.validation';

const router = Router();

// Preview cart total & validate coupon against DB prices
router.post(
  '/cart-preview',
  verifyToken,
  validate({ body: createCheckoutSessionSchema }),
  previewCartController
);

// Create pending order + Stripe Checkout Session
router.post(
  '/create-checkout-session',
  verifyToken,
  strictRateLimiter,
  validate({ body: createCheckoutSessionSchema }),
  createCheckoutSessionController
);

export const paymentRoutes = router;
