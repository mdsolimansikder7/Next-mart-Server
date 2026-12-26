import { AppError } from '../../utils/AppError.js';
import { AUTH_COOKIE_NAME, resolveOrSyncUser, verifyBetterAuthJwt, verifyBetterAuthSession, } from './auth.service.js';
function extractBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice(7).trim();
        return token.length > 0 ? token : null;
    }
    return null;
}
function extractAuthCookieToken(req) {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    return typeof token === 'string' && token.trim().length > 0 ? token.trim() : null;
}
function hasBetterAuthSessionCookie(req) {
    const cookieHeader = req.headers.cookie;
    if (!cookieHeader)
        return false;
    return (cookieHeader.includes('better-auth.session_token=') ||
        cookieHeader.includes('__Secure-better-auth.session_token='));
}
/**
 * Verifies JWT (Authorization: Bearer <jwt> or HttpOnly nextmart_token cookie) or Better Auth session cookie.
 * - Returns 401 for missing, invalid, or expired token/session.
 * - Resolves authoritative user record from MongoDB (never trusts client-sent userId or role).
 * - Returns 403 if the user is blocked (blocked users lose all authenticated actions).
 */
export const verifyToken = async (req, _res, next) => {
    try {
        const bearerToken = extractBearerToken(req);
        const cookieToken = extractAuthCookieToken(req);
        const cookieHeader = req.headers.cookie;
        let identity;
        if (bearerToken) {
            identity = await verifyBetterAuthJwt(bearerToken);
        }
        else if (cookieToken) {
            identity = await verifyBetterAuthJwt(cookieToken);
        }
        else if (cookieHeader && hasBetterAuthSessionCookie(req)) {
            identity = await verifyBetterAuthSession(cookieHeader);
        }
        else {
            throw new AppError('Authentication required. Please provide a valid token or session.', 401, {
                code: 'UNAUTHORIZED',
            });
        }
        const user = await resolveOrSyncUser(identity);
        if (user.status === 'blocked') {
            throw new AppError('Your account has been blocked. Contact support for assistance.', 403, {
                code: 'ACCOUNT_BLOCKED',
            });
        }
        req.user = {
            id: user._id.toString(),
            _id: user._id,
            authUserId: user.authUserId,
            email: user.email,
            name: user.name,
            role: user.role,
            status: user.status,
        };
        next();
    }
    catch (error) {
        next(error);
    }
};
/**
 * Optional authentication middleware for public routes that can optionally
 * customize behavior when a valid token is present (e.g., product owner/admin preview).
 */
export const optionalVerifyToken = async (req, _res, next) => {
    try {
        const bearerToken = extractBearerToken(req);
        const cookieToken = extractAuthCookieToken(req);
        const cookieHeader = req.headers.cookie;
        const jwtToken = bearerToken || cookieToken;
        if (!jwtToken && !(cookieHeader && hasBetterAuthSessionCookie(req))) {
            return next();
        }
        const identity = jwtToken
            ? await verifyBetterAuthJwt(jwtToken)
            : await verifyBetterAuthSession(cookieHeader);
        const user = await resolveOrSyncUser(identity);
        if (user.status !== 'blocked') {
            req.user = {
                id: user._id.toString(),
                _id: user._id,
                authUserId: user.authUserId,
                email: user.email,
                name: user.name,
                role: user.role,
                status: user.status,
            };
        }
        next();
    }
    catch {
        // Public route: ignore invalid optional token
        next();
    }
};
export function authorizeRoles(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(new AppError('Authentication required', 401, { code: 'UNAUTHORIZED' }));
        }
        if (req.user.status === 'blocked') {
            return next(new AppError('Account is blocked', 403, { code: 'ACCOUNT_BLOCKED' }));
        }
        if (!allowedRoles.includes(req.user.role)) {
            return next(new AppError(`Forbidden: requires role [${allowedRoles.join(', ')}]`, 403, {
                code: 'FORBIDDEN_ROLE',
            }));
        }
        next();
    };
}
export const verifyAdmin = authorizeRoles('admin');
export const verifySeller = authorizeRoles('seller');
export const verifyBuyer = authorizeRoles('buyer');
/**
 * Generic ownership check helper middleware factory.
 * Calls `getOwnerId(req)` and ensures the authenticated user owns the resource (or is admin if allowed).
 */
export function verifyOwnership(getOwnerId, options) {
    return async (req, _res, next) => {
        try {
            if (!req.user) {
                throw new AppError('Authentication required', 401, { code: 'UNAUTHORIZED' });
            }
            if (options?.allowAdmin && req.user.role === 'admin') {
                return next();
            }
            const ownerId = await getOwnerId(req);
            if (!ownerId) {
                throw new AppError(`${options?.resourceName || 'Resource'} not found`, 404, {
                    code: 'NOT_FOUND',
                });
            }
            if (ownerId !== req.user.id) {
                throw new AppError(`Forbidden: you do not own this ${options?.resourceName || 'resource'}`, 403, { code: 'FORBIDDEN_OWNERSHIP' });
            }
            next();
        }
        catch (error) {
            next(error);
        }
    };
}
