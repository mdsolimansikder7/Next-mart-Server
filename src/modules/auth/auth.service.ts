import { createRemoteJWKSet, jwtVerify, JWTPayload } from 'jose';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import { IUser, UserModel } from '../users/user.model';

export interface VerifiedIdentity {
  authUserId?: string;
  email: string;
  name?: string;
  avatar?: string;
  emailVerified?: boolean;
  provider?: 'credentials' | 'google';
}

let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks(): ReturnType<typeof createRemoteJWKSet> | null {
  if (!env.BETTER_AUTH_URL) return null;
  if (!cachedJwks) {
    const jwksUrl = new URL('/api/auth/jwks', env.BETTER_AUTH_URL);
    cachedJwks = createRemoteJWKSet(jwksUrl);
  }
  return cachedJwks;
}

function extractIdentityFromPayload(payload: JWTPayload): VerifiedIdentity {
  const email = typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '';
  if (!email) {
    throw new AppError('Token payload missing email claim', 401, { code: 'INVALID_TOKEN_PAYLOAD' });
  }

  const providerRaw = typeof payload.provider === 'string' ? payload.provider.toLowerCase() : undefined;
  const provider: 'credentials' | 'google' = providerRaw === 'google' ? 'google' : 'credentials';

  return {
    authUserId: typeof payload.sub === 'string' ? payload.sub : typeof payload.id === 'string' ? payload.id : undefined,
    email,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    avatar: typeof payload.image === 'string' ? payload.image : typeof payload.picture === 'string' ? payload.picture : undefined,
    emailVerified: Boolean(payload.emailVerified ?? payload.email_verified),
    provider,
  };
}

/**
 * Verifies a Better Auth JWT using HS256 (AUTH_SECRET) first,
 * falling back to Better Auth's remote JWKS endpoint if BETTER_AUTH_URL is configured.
 */
export async function verifyBetterAuthJwt(token: string): Promise<VerifiedIdentity> {
  const secretKey = new TextEncoder().encode(env.AUTH_SECRET);

  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ['HS256', 'HS384', 'HS512'],
    });
    return extractIdentityFromPayload(payload);
  } catch (hsError) {
    const jwks = getJwks();
    if (jwks) {
      try {
        const { payload } = await jwtVerify(token, jwks);
        return extractIdentityFromPayload(payload);
      } catch {
        // Fall through to unified 401 error
      }
    }

    const errName = hsError instanceof Error ? hsError.name : '';
    if (errName === 'JWTExpired') {
      throw new AppError('Authentication token has expired', 401, { code: 'TOKEN_EXPIRED' });
    }
    throw new AppError('Invalid authentication token', 401, { code: 'INVALID_TOKEN' });
  }
}

/**
 * Verifies a Better Auth session cookie by calling Better Auth's /api/auth/get-session endpoint.
 */
export async function verifyBetterAuthSession(cookieHeader: string): Promise<VerifiedIdentity> {
  if (!env.BETTER_AUTH_URL) {
    throw new AppError('Session verification requires BETTER_AUTH_URL or a Bearer JWT', 401, {
      code: 'AUTH_SESSION_UNAVAILABLE',
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const sessionUrl = new URL('/api/auth/get-session', env.BETTER_AUTH_URL).toString();
    const response = await fetch(sessionUrl, {
      method: 'GET',
      headers: {
        cookie: cookieHeader,
        accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AppError('Invalid or expired session', 401, { code: 'INVALID_SESSION' });
    }

    const data = (await response.json()) as {
      user?: {
        id?: string;
        email?: string;
        name?: string;
        image?: string;
        emailVerified?: boolean;
      };
    } | null;

    if (!data?.user?.email) {
      throw new AppError('No active session found', 401, { code: 'INVALID_SESSION' });
    }

    return {
      authUserId: data.user.id,
      email: data.user.email.toLowerCase().trim(),
      name: data.user.name,
      avatar: data.user.image,
      emailVerified: Boolean(data.user.emailVerified),
      provider: 'credentials',
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Failed to verify session with Better Auth', 401, {
      code: 'SESSION_VERIFICATION_FAILED',
    });
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Resolves the verified Better Auth identity against MongoDB's `users` collection.
 * Always assigns default role = 'buyer' on initial creation (including Google signup)
 * and NEVER trusts client-supplied user IDs or roles.
 */
export async function resolveOrSyncUser(identity: VerifiedIdentity): Promise<IUser> {
  const email = identity.email.toLowerCase().trim();

  let user = await UserModel.findOne({ email });

  if (!user) {
    const fallbackName = identity.name?.trim() || email.split('@')[0] || 'Nextmart User';
    user = await UserModel.create({
      authUserId: identity.authUserId,
      email,
      name: fallbackName,
      avatar: identity.avatar,
      provider: identity.provider ?? 'credentials',
      role: 'buyer', // Strictly default role = buyer (including Google signup)
      status: 'active',
      verification: {
        emailVerified: Boolean(identity.emailVerified),
        verifiedAt: identity.emailVerified ? new Date() : undefined,
        isVerifiedCreator: false,
      },
    });
  } else {
    let needsSave = false;
    if (identity.authUserId && !user.authUserId) {
      user.authUserId = identity.authUserId;
      needsSave = true;
    }
    if (identity.emailVerified && !user.verification.emailVerified) {
      user.verification.emailVerified = true;
      user.verification.verifiedAt = new Date();
      needsSave = true;
    }
    if (needsSave) {
      await user.save();
    }
  }

  return user;
}
