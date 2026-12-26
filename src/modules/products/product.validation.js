import { z } from 'zod';
export const productQuerySchema = z.object({
    search: z.string().trim().max(200).optional(),
    q: z.string().trim().max(200).optional(),
    category: z.string().trim().max(100).optional(),
    creator: z.string().trim().max(120).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    rating: z.coerce.number().min(0).max(5).optional(),
    fileType: z.string().trim().max(60).optional(),
    type: z.string().trim().max(60).optional(),
    sort: z
        .enum(['price_asc', 'price_desc', 'newest', 'recently_added', 'best_selling', 'popular'])
        .optional()
        .default('newest'),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(60).optional().default(12),
});
export const productIdParamSchema = z.object({
    id: z.string().trim().min(1, 'Invalid product ID or slug').max(200),
});
