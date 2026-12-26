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
  CLIENT_URL: z.string().url('CLIENT_URL must be a valid URL'),
  AUTH_SECRET: z.string().min(16, 'AUTH_SECRET must be at least 16 characters'),
  BETTER_AUTH_URL: z.string().url().optional(),
  AI_PROVIDER: z.enum(['auto', 'gemini', 'openai']).default('auto'),
  AI_MODEL: z.string().optional(),
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  FILE_STORAGE_DIR: z.string().default('./storage/private-files'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  if (process.env.NODE_ENV !== 'test') {
    process.exit(1);
  }
}

export const env = parsed.success
  ? parsed.data
  : {
      NODE_ENV: (process.env.NODE_ENV as 'development' | 'production' | 'test') || 'development',
      PORT: Number(process.env.PORT) || 5000,
      MONGODB_URI: process.env.MONGODB_URI || '',
      STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || '',
      STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || '',
      AI_API_KEY: process.env.AI_API_KEY || '',
      CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:3000',
      AUTH_SECRET: process.env.AUTH_SECRET || '',
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
      AI_PROVIDER: (process.env.AI_PROVIDER as 'auto' | 'gemini' | 'openai') || 'auto',
      AI_MODEL: process.env.AI_MODEL,
      SIGNED_URL_TTL_SECONDS: Number(process.env.SIGNED_URL_TTL_SECONDS) || 900,
      FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR || './storage/private-files',
    };
