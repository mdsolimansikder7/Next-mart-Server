import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import morgan from 'morgan';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { getPublicPreviewStorageRoot } from './utils/fileStorage.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFound.js';
import { globalRateLimiter } from './middlewares/rateLimiter.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { aiRoutes } from './modules/ai/ai.routes.js';
import { analyticsRoutes } from './modules/analytics/analytics.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { categoryRoutes } from './modules/categories/category.routes.js';
import { orderRoutes } from './modules/orders/order.routes.js';
import { stripeWebhookController, verifyCheckoutSessionController } from './modules/payments/payment.controller.js';
import { paymentRoutes } from './modules/payments/payment.routes.js';
import { verifyCheckoutSessionSchema } from './modules/payments/payment.validation.js';
import { optionalVerifyToken } from './modules/auth/auth.middleware.js';
import { strictRateLimiter } from './middlewares/rateLimiter.js';
import { validate } from './middlewares/validate.js';
import { productRoutes } from './modules/products/product.routes.js';
import { reviewRoutes } from './modules/reviews/review.routes.js';
import { sellerRoutes } from './modules/seller/seller.routes.js';
import { creatorRoutes, userRoutes } from './modules/users/user.routes.js';
export function createApp() {
    const app = express();
    app.set('trust proxy', 1);
    // Security headers (allow cross-origin loading of public preview images)
    app.use(helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    }));
    // CORS: allow configured CLIENT_URL / ALLOWED_ORIGINS (plus matching Vercel preview URLs)
    const allowedOrigins = new Set(String(env.ALLOWED_ORIGINS || env.CLIENT_URL)
        .split(',')
        .map((item) => item.trim().replace(/\/+$/, ''))
        .filter(Boolean));
    allowedOrigins.add(env.CLIENT_URL);
    let clientVercelPrefix = null;
    try {
        const clientHost = new URL(env.CLIENT_URL).hostname;
        if (clientHost.endsWith('.vercel.app')) {
            clientVercelPrefix = clientHost.replace(/\.vercel\.app$/, '');
        }
    }
    catch {
        // Ignore URL parse error
    }
    app.use(cors({
        origin: (origin, callback) => {
            // Allow server-to-server / webhook / curl requests with no Origin header
            if (!origin) {
                callback(null, true);
                return;
            }
            const normalizedOrigin = origin.trim().replace(/\/+$/, '');
            if (allowedOrigins.has(normalizedOrigin)) {
                callback(null, true);
                return;
            }
            try {
                const originHost = new URL(normalizedOrigin).hostname;
                if (clientVercelPrefix &&
                    originHost.endsWith('.vercel.app') &&
                    originHost.startsWith(`${clientVercelPrefix}-`)) {
                    callback(null, true);
                    return;
                }
            }
            catch {
                // Fall through
            }
            callback(new Error(`CORS policy: origin ${origin} is not allowed`));
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'stripe-signature'],
    }));
    // Logging
    if (env.NODE_ENV !== 'test') {
        app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
    }
    // Instant 204 for browser favicon requests on serverless
    app.get(['/favicon.ico', '/favicon.png'], (_req, res) => {
        res.status(204).end();
    });
    // Ensure cached MongoDB connection on Vercel serverless cold starts
    app.use(async (_req, _res, next) => {
        if (process.env.VERCEL && mongoose.connection.readyState !== 1) {
            try {
                await connectDatabase();
            }
            catch (err) {
                next(err);
                return;
            }
        }
        next();
    });
    // Stripe Webhook MUST receive raw Buffer body before express.json()
    app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), stripeWebhookController);
    // Body & cookie parsers
    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: true, limit: '1mb' }));
    app.use(cookieParser());
    // Public preview images (private digital product files are never served statically)
    app.use('/uploads/previews', express.static(getPublicPreviewStorageRoot(), {
        maxAge: '7d',
        index: false,
    }));
    // Global rate limiter for API routes
    app.use('/api', globalRateLimiter);
    // Health check endpoints
    const healthHandler = (_req, res) => {
        const dbStateMap = {
            0: 'disconnected',
            1: 'connected',
            2: 'connecting',
            3: 'disconnecting',
        };
        res.status(200).json({
            success: true,
            status: 'ok',
            service: 'nextmart-api',
            environment: env.NODE_ENV,
            database: dbStateMap[mongoose.connection.readyState] || 'unknown',
            uptimeSeconds: Math.floor(process.uptime()),
            timestamp: new Date().toISOString(),
        });
    };
    app.get('/', (_req, res) => {
        res.status(200).json({
            success: true,
            service: 'nextmart-api',
            status: 'running',
            health: '/api/health',
            timestamp: new Date().toISOString(),
        });
    });
    app.get('/api', (_req, res) => {
        res.status(200).json({
            success: true,
            service: 'nextmart-api',
            status: 'running',
            health: '/api/health',
            timestamp: new Date().toISOString(),
        });
    });
    app.get('/health', healthHandler);
    app.get('/api/health', healthHandler);
    // Modular API routes
    app.use('/api/auth', authRoutes);
    app.use('/api/users', userRoutes);
    app.use('/api/buyer', userRoutes);
    app.use('/api/creators', creatorRoutes);
    app.use('/api/categories', categoryRoutes);
    app.use('/api/products', productRoutes);
    app.use('/api/orders', orderRoutes);
    app.use('/api/payments', paymentRoutes);
    app.post('/api/checkout/verify', optionalVerifyToken, strictRateLimiter, validate({ body: verifyCheckoutSessionSchema }), verifyCheckoutSessionController);
    app.use('/api/reviews', reviewRoutes);
    app.use('/api/seller', sellerRoutes);
    app.use('/api/admin', adminRoutes);
    app.use('/api/analytics', analyticsRoutes);
    app.use('/api/ai', aiRoutes);
    // 404 & central error handler
    app.use(notFoundHandler);
    app.use(errorHandler);
    return app;
}
const app = createApp();
export default app;
