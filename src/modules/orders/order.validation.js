import { z } from 'zod';
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const orderIdParamSchema = z.object({
    id: z.string().regex(objectIdRegex, 'Invalid order ID'),
});
export const downloadSignParamsSchema = z.object({
    orderId: z.string().regex(objectIdRegex, 'Invalid order ID'),
    productId: z.string().regex(objectIdRegex, 'Invalid product ID').optional(),
});
export const downloadFileQuerySchema = z.object({
    token: z.string().min(10, 'Download token is required'),
});
export const cartPreviewSchema = z.object({
    items: z
        .array(z.object({
        productId: z.string().regex(objectIdRegex, 'Invalid product ID'),
    }))
        .min(1, 'Cart must contain at least one product')
        .max(25, 'Maximum 25 items per order'),
    couponCode: z.string().trim().min(2).max(40).optional(),
});
