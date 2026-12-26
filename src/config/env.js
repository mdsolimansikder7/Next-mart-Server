import dotenv from 'dotenv';
import { z } from 'zod';
dotenv.config();
const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    STRIPE_SECRET_KEY: z.string().min(1, 'STRIPE_SECRET_KEY is required'),
    STRIPE_WEBHOOK_SECRET: z.string().min(1, 'STRIPE_WEBHOOK_SECRET is required'),
    AI_API_KEY: z.string().min(1, 'AI_API_KEY is required'),
    CLIENT_URL: z.string().min(1, 'CLIENT_URL is required'),
    ALLOWED_ORIGINS: z.string().optional(),
    AUTH_SECRET: z.string().min(16, 'AUTH_SECRET must be at least 16 characters'),
    BETTER_AUTH_URL: z.string().url().optional(),
    AI_PROVIDER: z.enum(['auto', 'gemini', 'openai']).default('auto'),
    AI_MODEL: z.string().optional(),
    SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    FILE_STORAGE_DIR: z.string().default('./storage/private-files'),
    JWT_EXPIRES_IN: z.string().min(1).default('7d'),
    SERVER_URL: z.string().url().optional(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    GOOGLE_SECRET_ID: z.string().min(1).optional(),
    GOOGLE_CALLBACK_URL: z.string().url().optional(),
    GOOGLE_SUCCESS_REDIRECT_URL: z.string().url().optional(),
    GOOGLE_FAILURE_REDIRECT_URL: z.string().url().optional(),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
    if (process.env.NODE_ENV !== 'test') {
        process.exit(1);
    }
}
const rawEnv = parsed.success
    ? parsed.data
    : {
        NODE_ENV: process.env.NODE_ENV || 'development',
        PORT: Number(process.env.PORT) || 5000,
        MONGODB_URI: process.env.MONGODB_URI || '',
        STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || '',
        STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || '',
        AI_API_KEY: process.env.AI_API_KEY || '',
        CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:3000',
        AUTH_SECRET: process.env.AUTH_SECRET || '',
        BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
        AI_PROVIDER: process.env.AI_PROVIDER || 'auto',
        AI_MODEL: process.env.AI_MODEL,
        SIGNED_URL_TTL_SECONDS: Number(process.env.SIGNED_URL_TTL_SECONDS) || 900,
        FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR || './storage/private-files',
        JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
        SERVER_URL: process.env.SERVER_URL,
        GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
        GOOGLE_SECRET_ID: process.env.GOOGLE_SECRET_ID,
        GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL,
        GOOGLE_SUCCESS_REDIRECT_URL: process.env.GOOGLE_SUCCESS_REDIRECT_URL,
        GOOGLE_FAILURE_REDIRECT_URL: process.env.GOOGLE_FAILURE_REDIRECT_URL,
    };
export const env = {
    ...rawEnv,
    CLIENT_URL: (rawEnv.CLIENT_URL || 'http://localhost:3000').split(',')[0].trim().replace(/\/+$/, ''),
    ALLOWED_ORIGINS: rawEnv.ALLOWED_ORIGINS || rawEnv.CLIENT_URL || 'http://localhost:3000',
    STRIPE_WEBHOOK_SECRET: (rawEnv.STRIPE_WEBHOOK_SECRET || '').trim(),
    GOOGLE_CLIENT_SECRET: rawEnv.GOOGLE_CLIENT_SECRET || rawEnv.GOOGLE_SECRET_ID,
};
