import { z } from 'zod';
export const registerSchema = z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    email: z.string().trim().email('Enter a valid email address').toLowerCase(),
    password: z
        .string()
        .min(6, 'Password must be at least 6 characters')
        .max(128)
        .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
        .regex(/[a-z]/, 'Password must contain at least one lowercase letter'),
    image: z.string().url('Profile photo must be a valid URL').max(2000).optional().or(z.literal('')),
    avatar: z.string().url('Profile photo must be a valid URL').max(2000).optional().or(z.literal('')),
});
export const loginSchema = z.object({
    email: z.string().trim().email('Enter a valid email address').toLowerCase(),
    password: z.string().min(1, 'Password is required').max(128),
});
export const googleTokenLoginSchema = z
    .object({
    idToken: z.string().trim().min(10, 'Invalid idToken').optional(),
    credential: z.string().trim().min(10, 'Invalid credential').optional(),
    accessToken: z.string().trim().min(10, 'Invalid accessToken').optional(),
})
    .strict()
    .refine((data) => Boolean(data.idToken || data.credential || data.accessToken), {
    message: 'Provide idToken, credential, or accessToken from Google',
    path: ['idToken'],
});
export const googleInitQuerySchema = z.object({
    redirect: z.string().trim().max(500).optional(),
    callbackUrl: z.string().trim().max(500).optional(),
});
