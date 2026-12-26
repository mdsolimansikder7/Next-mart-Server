import { z } from 'zod';
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const createReviewSchema = z.object({
    productId: z.string().regex(objectIdRegex, 'Invalid product ID'),
    rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5').max(5),
    title: z.string().trim().max(140).optional(),
    comment: z.string().trim().min(5, 'Comment must be at least 5 characters').max(2000),
});
export const updateReviewSchema = z
    .object({
    rating: z.coerce.number().int().min(1).max(5).optional(),
    title: z.string().trim().max(140).optional(),
    comment: z.string().trim().min(5).max(2000).optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update the review',
});
export const reviewIdParamSchema = z.object({
    id: z.string().regex(objectIdRegex, 'Invalid review ID'),
});
export const reviewProductIdParamSchema = z.object({
    productId: z.string().regex(objectIdRegex, 'Invalid product ID'),
});
