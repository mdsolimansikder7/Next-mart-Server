import { z } from 'zod';
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const createProductSchema = z
    .object({
    name: z.string().trim().min(3, 'Product name must be at least 3 characters').max(160),
    description: z.string().trim().min(20, 'Description must be at least 20 characters').max(8000),
    shortDescription: z.string().trim().max(300).optional(),
    price: z.coerce.number().min(0.5, 'Price must be at least $0.50').max(100000),
    category: z.string().trim().min(1, 'Category is required').max(100),
    tags: z.array(z.string().trim().min(1).max(40)).max(15).optional().default([]),
    fileType: z.string().trim().min(1).max(60),
    fileSize: z.coerce.number().min(0).optional(),
    fileKey: z.string().trim().min(3, 'Private file key is required').max(300),
    previewImages: z.array(z.string().url('Each preview image must be a valid URL')).max(10).optional().default([]),
    demoUrl: z.string().url('Demo URL must be valid').max(500).optional().or(z.literal('')),
    version: z.string().trim().max(30).optional().default('1.0.0'),
})
    .strict(); // Prevents seller from sending status, isFeatured, totalSales, etc.
export const updateProductSchema = z
    .object({
    name: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().min(20).max(8000).optional(),
    shortDescription: z.string().trim().max(300).optional(),
    price: z.coerce.number().min(0.5).max(100000).optional(),
    category: z.string().trim().min(1).max(100).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
    fileType: z.string().trim().min(1).max(60).optional(),
    fileSize: z.coerce.number().min(0).optional(),
    fileKey: z.string().trim().min(3).max(300).optional(),
    previewImages: z.array(z.string().url()).max(10).optional(),
    demoUrl: z.string().url().max(500).optional().or(z.literal('')),
    version: z.string().trim().max(30).optional(),
    changelog: z.string().trim().max(1000).optional(),
    status: z.enum(['archived']).optional(),
    reason: z.string().trim().max(500).optional(),
})
    .strict();
export const updateSellerProfileSchema = z
    .object({
    name: z.string().trim().min(2).max(120).optional(),
    storeName: z.string().trim().min(2).max(100).optional(),
    avatar: z.string().url().max(500).optional().or(z.literal('')),
    phone: z.string().trim().max(30).optional(),
    bio: z.string().trim().max(1000).optional(),
    website: z.string().url().max(300).optional().or(z.literal('')),
    socialLinks: z
        .object({
        twitter: z.string().trim().max(300).optional(),
        github: z.string().trim().max(300).optional(),
        dribbble: z.string().trim().max(300).optional(),
        portfolio: z.string().trim().max(300).optional(),
    })
        .optional(),
})
    .strict();
export const sellerProductIdParamSchema = z.object({
    id: z.string().regex(objectIdRegex, 'Invalid product ID'),
});
