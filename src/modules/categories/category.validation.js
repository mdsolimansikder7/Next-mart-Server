import { z } from 'zod';
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const createCategorySchema = z.object({
    name: z.string().trim().min(2).max(80),
    slug: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be URL-friendly lowercase letters, numbers, and hyphens')
        .max(100)
        .optional(),
    description: z.string().trim().max(500).optional(),
    icon: z.string().trim().max(200).optional(),
    isActive: z.boolean().optional().default(true),
});
export const updateCategorySchema = createCategorySchema.partial();
export const categoryIdParamSchema = z.object({
    id: z.string().regex(objectIdRegex, 'Invalid category ID'),
});
