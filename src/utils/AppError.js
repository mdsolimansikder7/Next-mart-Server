export class AppError extends Error {
    statusCode;
    isOperational;
    code;
    details;
    constructor(message, statusCode = 500, options) {
        super(message);
        this.statusCode = statusCode;
        this.code = options?.code;
        this.details = options?.details;
        this.isOperational = options?.isOperational ?? true;
        Object.setPrototypeOf(this, new.target.prototype);
        Error.captureStackTrace(this, this.constructor);
    }
}
