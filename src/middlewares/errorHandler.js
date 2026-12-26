import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
export const errorHandler = (err, _req, res, _next) => {
    let statusCode = 500;
    let message = 'Internal server error';
    let code;
    let details;
    if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
        code = err.code;
        details = err.details;
    }
    else if (err instanceof ZodError) {
        statusCode = 400;
        message = 'Validation failed';
        code = 'VALIDATION_ERROR';
        details = err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
        }));
    }
    else if (err instanceof mongoose.Error.ValidationError) {
        statusCode = 400;
        message = 'Database validation error';
        code = 'DB_VALIDATION_ERROR';
        details = Object.values(err.errors).map((e) => ({
            path: e.path,
            message: e.message,
        }));
    }
    else if (err instanceof mongoose.Error.CastError) {
        statusCode = 400;
        message = `Invalid value for ${err.path}`;
        code = 'INVALID_ID';
    }
    else if (typeof err === 'object' && err !== null && 'code' in err && err.code === 11000) {
        statusCode = 409;
        message = 'Duplicate resource already exists';
        code = 'DUPLICATE_KEY';
        const keyValue = err.keyValue;
        if (keyValue) {
            details = keyValue;
        }
    }
    else if (err instanceof SyntaxError && 'body' in err) {
        statusCode = 400;
        message = 'Malformed JSON payload';
        code = 'INVALID_JSON';
    }
    if (statusCode >= 500) {
        console.error('[ErrorHandler]', err);
    }
    res.status(statusCode).json({
        success: false,
        message,
        ...(code ? { code } : {}),
        ...(details ? { details } : {}),
        ...(env.NODE_ENV === 'development' && statusCode >= 500 && err instanceof Error
            ? { stack: err.stack }
            : {}),
    });
};
