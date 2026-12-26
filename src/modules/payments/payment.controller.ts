import { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import {
  calculateCartSummary,
  createCheckoutSession,
  handleStripeWebhookEvent,
} from './payment.service';

export const previewCartController = asyncHandler(async (req: Request, res: Response) => {
  const summary = await calculateCartSummary(req.user!, req.body.items, req.body.couponCode);
  return sendSuccess(res, {
    items: summary.orderItems.map(({ fileKey: _hidden, ...safeItem }) => safeItem),
    subtotal: summary.subtotal,
    discountAmount: summary.discountAmount,
    totalAmount: summary.totalAmount,
    couponCode: summary.couponCode,
  });
});

export const createCheckoutSessionController = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await createCheckoutSession(req.user!, req.body);
    return sendSuccess(res, result, {
      statusCode: 201,
      message: 'Stripe Checkout session created',
    });
  }
);

export const stripeWebhookController = asyncHandler(async (req: Request, res: Response) => {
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
