import { z } from 'zod';
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const productQuerySchema = z.object({
    search: z.string().trim().max(200).optional(),
    q: z.string().trim().max(200).optional(),
    category: z.string().trim().max(100).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    rating: z.coerce.number().min(0).max(5).optional(),
    fileType: z.string().trim().max(30).optional(),
    sort: z.enum(['price_asc', 'price_desc', 'newest', 'best_selling']).optional().default('newest'),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(60).optional().default(12),
});
export const productIdParamSchema = z.object({
    id: z.string().regex(objectIdRegex, 'Invalid product ID'),
});
