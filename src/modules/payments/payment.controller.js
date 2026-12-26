import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { calculateCartSummary, createCheckoutSession, handleStripeWebhookEvent, verifyCheckoutSession, } from './payment.service.js';
export const previewCartController = asyncHandler(async (req, res) => {
    const summary = await calculateCartSummary(req.user, req.body.items, req.body.couponCode);
    return sendSuccess(res, {
        items: summary.orderItems.map(({ fileKey: _hidden, ...safeItem }) => safeItem),
        subtotal: summary.subtotal,
        discountAmount: summary.discountAmount,
        totalAmount: summary.totalAmount,
        couponCode: summary.couponCode,
    });
});
export const createCheckoutSessionController = asyncHandler(async (req, res) => {
    const result = await createCheckoutSession(req.user, req.body);
    return sendSuccess(res, result, {
        statusCode: 201,
        message: 'Stripe Checkout session created',
    });
});
export const verifyCheckoutSessionController = asyncHandler(async (req, res) => {
    const result = await verifyCheckoutSession(req.body.sessionId, req.user);
    return sendSuccess(res, result, {
        message: result.paid ? 'Payment verified and confirmed' : 'Checkout session retrieved',
    });
});
export const stripeWebhookController = asyncHandler(async (req, res) => {
    const signature = req.headers['stripe-signature'];
    if (!signature || typeof signature !== 'string') {
        throw new AppError('Missing stripe-signature header', 400, {
            code: 'MISSING_WEBHOOK_SIGNATURE',
        });
    }
    if (!Buffer.isBuffer(req.body)) {
        throw new AppError('Webhook requires raw request body', 400, {
            code: 'RAW_BODY_REQUIRED',
        });
    }
    const result = await handleStripeWebhookEvent(req.body, signature);
    return res.status(200).json({ success: true, ...result });
});
