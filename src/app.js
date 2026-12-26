import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFound.js';
import { globalRateLimiter } from './middlewares/rateLimiter.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { aiRoutes } from './modules/ai/ai.routes.js';
import { analyticsRoutes } from './modules/analytics/analytics.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { categoryRoutes } from './modules/categories/category.routes.js';
import { orderRoutes } from './modules/orders/order.routes.js';
import { stripeWebhookController } from './modules/payments/payment.controller.js';
import { paymentRoutes } from './modules/payments/payment.routes.js';
import { productRoutes } from './modules/products/product.routes.js';
import { reviewRoutes } from './modules/reviews/review.routes.js';
import { sellerRoutes } from './modules/seller/seller.routes.js';
import { creatorRoutes, userRoutes } from './modules/users/user.routes.js';
export function createApp() {
    const app = express();
    app.set('trust proxy', 1);
    // Security headers
    app.use(helmet());
    // Strict CORS: allow only CLIENT_URL
    app.use(cors({
        origin: (origin, callback) => {
            // Allow server-to-server / webhook / curl requests with no Origin header
            if (!origin) {
                callback(null, true);
                return;
            }
            if (origin === env.CLIENT_URL) {
                callback(null, true);
                return;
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
    // Stripe Webhook MUST receive raw Buffer body before express.json()
    app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), stripeWebhookController);
    // Body & cookie parsers
    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: true, limit: '1mb' }));
    app.use(cookieParser());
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
