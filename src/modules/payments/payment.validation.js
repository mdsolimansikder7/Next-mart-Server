import { z } from 'zod';
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const createCheckoutSessionSchema = z.object({
    items: z
        .array(z.object({
        productId: z.string().regex(objectIdRegex, 'Invalid product ID'),
    }))
        .min(1, 'At least one product is required for checkout')
        .max(25, 'Maximum 25 items per checkout'),
    couponCode: z.string().trim().min(2).max(40).optional(),
});
export const verifyCheckoutSessionSchema = z.object({
    sessionId: z.string().trim().min(5, 'Valid Stripe session ID is required').max(300),
});
