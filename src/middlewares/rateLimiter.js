import rateLimit from 'express-rate-limit';
export const globalRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many requests, please try again later.',
        code: 'RATE_LIMIT_EXCEEDED',
    },
});
export const strictRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many requests to this endpoint, please slow down.',
        code: 'RATE_LIMIT_EXCEEDED',
    },
});
export const aiRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'AI recommendation rate limit exceeded. Please try again in a few minutes.',
        code: 'AI_RATE_LIMIT_EXCEEDED',
    },
});
