import { NextFunction, Request, RequestHandler, Response } from 'express';
import { UserRole } from '../../types/common';
import { AppError } from '../../utils/AppError';
import {
  resolveOrSyncUser,
  verifyBetterAuthJwt,
  verifyBetterAuthSession,
} from './auth.service';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    return token.length > 0 ? token : null;
  }
  return null;
}

function hasBetterAuthSessionCookie(req: Request): boolean {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return false;
  return (
    cookieHeader.includes('better-auth.session_token=') ||
    cookieHeader.includes('__Secure-better-auth.session_token=')
  );
}

/**
 * Verifies Better Auth JWT (Authorization: Bearer <jwt>) or Better Auth session cookie.
 * - Returns 401 for missing, invalid, or expired token/session.
 * - Resolves authoritative user record from MongoDB (never trusts client-sent userId or role).
 * - Returns 403 if the user is blocked (blocked users lose all authenticated actions).
 */
export const verifyToken: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const bearerToken = extractBearerToken(req);
    const cookieHeader = req.headers.cookie;

    let identity;
    if (bearerToken) {
      identity = await verifyBetterAuthJwt(bearerToken);
    } else if (cookieHeader && hasBetterAuthSessionCookie(req)) {
      identity = await verifyBetterAuthSession(cookieHeader);
    } else {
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
  } catch (error) {
    next(error);
  }
};

/**
 * Optional authentication middleware for public routes that can optionally
 * customize behavior when a valid token is present (e.g., product owner/admin preview).
 */
export const optionalVerifyToken: RequestHandler = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const bearerToken = extractBearerToken(req);
    const cookieHeader = req.headers.cookie;
    if (!bearerToken && !(cookieHeader && hasBetterAuthSessionCookie(req))) {
      return next();
    }

    const identity = bearerToken
      ? await verifyBetterAuthJwt(bearerToken)
      : await verifyBetterAuthSession(cookieHeader!);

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
  } catch {
    // Public route: ignore invalid optional token
    next();
  }
};

export function authorizeRoles(...allowedRoles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, { code: 'UNAUTHORIZED' }));
    }
    if (req.user.status === 'blocked') {
      return next(new AppError('Account is blocked', 403, { code: 'ACCOUNT_BLOCKED' }));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(`Forbidden: requires role [${allowedRoles.join(', ')}]`, 403, {
          code: 'FORBIDDEN_ROLE',
        })
      );
    }
    next();
  };
}

export const verifyAdmin: RequestHandler = authorizeRoles('admin');
export const verifySeller: RequestHandler = authorizeRoles('seller');
export const verifyBuyer: RequestHandler = authorizeRoles('buyer');

/**
 * Generic ownership check helper middleware factory.
 * Calls `getOwnerId(req)` and ensures the authenticated user owns the resource (or is admin if allowed).
 */
export function verifyOwnership(
  getOwnerId: (req: Request) => Promise<string | null>,
  options?: { allowAdmin?: boolean; resourceName?: string }
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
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
        throw new AppError(
          `Forbidden: you do not own this ${options?.resourceName || 'resource'}`,
          403,
          { code: 'FORBIDDEN_OWNERSHIP' }
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
