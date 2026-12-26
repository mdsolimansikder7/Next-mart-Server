import { Router } from 'express';
import { strictRateLimiter } from '../../middlewares/rateLimiter.js';
import { validate } from '../../middlewares/validate.js';
import { verifyToken } from '../auth/auth.middleware.js';
import { createCheckoutSessionController, previewCartController, } from './payment.controller.js';
import { createCheckoutSessionSchema } from './payment.validation.js';
const router = Router();
// Preview cart total & validate coupon against DB prices
router.post('/cart-preview', verifyToken, validate({ body: createCheckoutSessionSchema }), previewCartController);
// Create pending order + Stripe Checkout Session
router.post('/create-checkout-session', verifyToken, strictRateLimiter, validate({ body: createCheckoutSessionSchema }), createCheckoutSessionController);
export const paymentRoutes = router;
