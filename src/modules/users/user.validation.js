import { z } from 'zod';
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const updateProfileSchema = z
    .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
    avatar: z.string().url('Avatar must be a valid URL').max(500).optional().or(z.literal('')),
    phone: z.string().trim().max(30).optional(),
    bio: z.string().trim().max(1000).optional(),
    website: z.string().url('Website must be a valid URL').max(300).optional().or(z.literal('')),
    socialLinks: z
        .object({
        twitter: z.string().trim().max(300).optional(),
        github: z.string().trim().max(300).optional(),
        dribbble: z.string().trim().max(300).optional(),
        portfolio: z.string().trim().max(300).optional(),
    })
        .optional(),
})
    .strict(); // Reject any non-whitelisted fields like role, status, sellerApplication
export const sellerApplicationSchema = z.object({
    storeName: z.string().trim().min(2, 'Store name must be at least 2 characters').max(100),
    bio: z.string().trim().min(20, 'Please tell us at least 20 characters about your work').max(1000),
    portfolioUrl: z.string().url('Portfolio URL must be a valid URL').max(500),
    skills: z.array(z.string().trim().min(1).max(50)).max(15).optional().default([]),
});
export const wishlistProductParamSchema = z.object({
    productId: z.string().regex(objectIdRegex, 'Invalid product ID'),
});
