import { z } from 'zod';
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
export const adminIdParamSchema = z.object({
    id: z.string().regex(objectIdRegex, 'Invalid resource ID'),
});
export const changeUserRoleSchema = z.object({
    role: z.enum(['buyer', 'seller', 'admin']),
});
export const changeUserStatusSchema = z.object({
    status: z.enum(['active', 'blocked']),
});
export const rejectionReasonSchema = z.object({
    reason: z.string().trim().min(5, 'A clear reason (at least 5 characters) is required').max(1000),
});
export const toggleFeaturedSchema = z.object({
    isFeatured: z.boolean(),
});
export const createCouponSchema = z
    .object({
    code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9_-]{3,32}$/, 'Coupon code must be 3-32 alphanumeric characters, hyphens, or underscores'),
    discountType: z.enum(['percentage', 'fixed']),
    discountValue: z.coerce.number().positive('Discount value must be greater than 0'),
    minOrderAmount: z.coerce.number().min(0).optional().default(0),
    maxDiscountAmount: z.coerce.number().positive().optional(),
    usageLimit: z.coerce.number().int().min(1).optional(),
    isActive: z.boolean().optional().default(true),
    expiresAt: z.coerce.date().optional(),
})
    .refine((data) => !(data.discountType === 'percentage' && data.discountValue > 95), { message: 'Percentage discount cannot exceed 95%', path: ['discountValue'] });
export const updateCouponSchema = z
    .object({
    discountType: z.enum(['percentage', 'fixed']).optional(),
    discountValue: z.coerce.number().positive().optional(),
    minOrderAmount: z.coerce.number().min(0).optional(),
    maxDiscountAmount: z.coerce.number().positive().nullable().optional(),
    usageLimit: z.coerce.number().int().min(1).nullable().optional(),
    isActive: z.boolean().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
});
export const couponCodeParamSchema = z.object({
    code: z.string().trim().min(3).max(32),
});
