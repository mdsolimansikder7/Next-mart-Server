import { Router } from 'express';
import { strictRateLimiter } from '../../middlewares/rateLimiter.js';
import { validate } from '../../middlewares/validate.js';
import { optionalVerifyToken, verifyToken } from '../auth/auth.middleware.js';
import { createCheckoutSessionController, previewCartController, verifyCheckoutSessionController, } from './payment.controller.js';
import { createCheckoutSessionSchema, verifyCheckoutSessionSchema } from './payment.validation.js';
const router = Router();
// Preview cart total & validate coupon against DB prices
router.post('/cart-preview', verifyToken, validate({ body: createCheckoutSessionSchema }), previewCartController);
// Create pending order + Stripe Checkout Session
router.post('/create-checkout-session', verifyToken, strictRateLimiter, validate({ body: createCheckoutSessionSchema }), createCheckoutSessionController);
// Verify Stripe Checkout Session and return confirmed order receipt
router.post('/verify-session', optionalVerifyToken, strictRateLimiter, validate({ body: verifyCheckoutSessionSchema }), verifyCheckoutSessionController);
export const paymentRoutes = router;
