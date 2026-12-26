import crypto from 'node:crypto';
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { UserModel } from '../users/user.model.js';
import { resolveOrSyncUser, signAuthToken } from './auth.service.js';
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const GOOGLE_TOKENINFO_ENDPOINT = 'https://oauth2.googleapis.com/tokeninfo';
const GOOGLE_JWKS_URL = new URL('https://www.googleapis.com/oauth2/v3/certs');
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const OAUTH_TIMEOUT_MS = 10000;
export const GOOGLE_OAUTH_STATE_COOKIE = 'nextmart_google_oauth_state';
let cachedGoogleJwks = null;
function getGoogleJwks() {
    if (!cachedGoogleJwks) {
        cachedGoogleJwks = createRemoteJWKSet(GOOGLE_JWKS_URL);
    }
    return cachedGoogleJwks;
}
export function assertGoogleOAuthConfigured() {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
        throw new AppError('Google OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_SECRET_ID (or GOOGLE_CLIENT_SECRET).', 503, {
            code: 'GOOGLE_AUTH_NOT_CONFIGURED',
        });
    }
}
export function getGoogleCallbackUrl(req) {
    if (env.GOOGLE_CALLBACK_URL) {
        return env.GOOGLE_CALLBACK_URL;
    }
    if (env.SERVER_URL) {
        return new URL('/api/auth/google/callback', env.SERVER_URL).toString();
    }
    const forwardedHost = req?.get?.('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || req?.get?.('host');
    if (host) {
        const forwardedProto = req?.get?.('x-forwarded-proto')?.split(',')[0]?.trim();
        const protocol = forwardedProto || req.protocol || (process.env.VERCEL ? 'https' : 'http');
        return `${protocol}://${host}/api/auth/google/callback`;
    }
    return `http://localhost:${env.PORT}/api/auth/google/callback`;
}
export function getOAuthStateCookieOptions() {
    const isProduction = env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'lax',
        path: '/api/auth/google',
        maxAge: 10 * 60 * 1000, // 10 minutes
    };
}
export function getClearOAuthStateCookieOptions() {
    const isProduction = env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'lax',
        path: '/api/auth/google',
    };
}
/**
 * Sanitizes an optional client redirect target so only relative paths or CLIENT_URL origin are accepted.
 */
export function sanitizeClientRedirect(redirectParam) {
    if (typeof redirectParam !== 'string')
        return null;
    const trimmed = redirectParam.trim();
    if (!trimmed)
        return null;
    if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
        return new URL(trimmed, env.CLIENT_URL).toString();
    }
    try {
        const parsed = new URL(trimmed);
        const allowedOrigin = new URL(env.CLIENT_URL).origin;
        if (parsed.origin === allowedOrigin) {
            return parsed.toString();
        }
    }
    catch {
        // Ignore malformed redirect values
    }
    return null;
}
export function buildSuccessRedirectUrl(token, customRedirectUrl) {
    const baseUrl = customRedirectUrl ||
        env.GOOGLE_SUCCESS_REDIRECT_URL ||
        new URL('/auth/callback', env.CLIENT_URL).toString();
    const url = new URL(baseUrl);
    url.searchParams.set('token', token);
    url.searchParams.set('provider', 'google');
    return url.toString();
}
export function buildFailureRedirectUrl(errorCode, message) {
    const baseUrl = env.GOOGLE_FAILURE_REDIRECT_URL ||
        new URL('/login', env.CLIENT_URL).toString();
    const url = new URL(baseUrl);
    url.searchParams.set('error', errorCode || 'google_auth_failed');
    if (message) {
        url.searchParams.set('message', message);
    }
    return url.toString();
}
/**
 * Generates Google OAuth 2.0 authorization URL with PKCE (S256) and signed state cookie.
 */
export async function createGoogleAuthRequest(req, redirectParam) {
    assertGoogleOAuthConfigured();
    const state = crypto.randomBytes(32).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const callbackUrl = getGoogleCallbackUrl(req);
    const redirectUrl = sanitizeClientRedirect(redirectParam);
    const secretKey = new TextEncoder().encode(env.AUTH_SECRET);
    const stateCookieToken = await new SignJWT({
        state,
        codeVerifier,
        callbackUrl,
        redirectUrl: redirectUrl || undefined,
    })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('10m')
        .sign(secretKey);
    const authUrl = new URL(GOOGLE_AUTH_ENDPOINT);
    authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', callbackUrl);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'select_account');
    return {
        authUrl: authUrl.toString(),
        stateCookieToken,
        callbackUrl,
    };
}
/**
 * Verifies the signed OAuth state cookie and performs constant-time state comparison.
 */
export async function verifyGoogleOAuthState(stateCookieToken, returnedState) {
    if (!stateCookieToken || !returnedState) {
        throw new AppError('Invalid or missing Google OAuth state', 400, {
            code: 'INVALID_OAUTH_STATE',
        });
    }
    const secretKey = new TextEncoder().encode(env.AUTH_SECRET);
    let payload;
    try {
        const verified = await jwtVerify(stateCookieToken, secretKey, {
            algorithms: ['HS256'],
        });
        payload = verified.payload;
    }
    catch {
        throw new AppError('Google OAuth session expired or invalid. Please try again.', 400, {
            code: 'EXPIRED_OAUTH_STATE',
        });
    }
    const expectedState = typeof payload.state === 'string' ? payload.state : '';
    const expectedBuf = Buffer.from(expectedState);
    const returnedBuf = Buffer.from(String(returnedState));
    if (expectedBuf.length === 0 ||
        expectedBuf.length !== returnedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, returnedBuf)) {
        throw new AppError('Google OAuth state mismatch', 400, {
            code: 'OAUTH_STATE_MISMATCH',
        });
    }
    return {
        codeVerifier: typeof payload.codeVerifier === 'string' ? payload.codeVerifier : undefined,
        callbackUrl: typeof payload.callbackUrl === 'string' ? payload.callbackUrl : undefined,
        redirectUrl: typeof payload.redirectUrl === 'string' ? payload.redirectUrl : null,
    };
}
async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), OAUTH_TIMEOUT_MS);
    try {
        return await fetch(url, {
            ...options,
            signal: controller.signal,
        });
    }
    catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new AppError('Google authentication request timed out', 504, {
                code: 'GOOGLE_AUTH_TIMEOUT',
            });
        }
        throw new AppError('Unable to reach Google authentication service', 502, {
            code: 'GOOGLE_AUTH_NETWORK_ERROR',
        });
    }
    finally {
        clearTimeout(timeout);
    }
}
/**
 * Exchanges a Google authorization code for OAuth tokens.
 */
export async function exchangeGoogleCodeForTokens({ code, codeVerifier, callbackUrl }) {
    assertGoogleOAuthConfigured();
    const params = new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
    });
    if (codeVerifier) {
        params.set('code_verifier', codeVerifier);
    }
    const response = await fetchWithTimeout(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
        },
        body: params.toString(),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || (!data.id_token && !data.access_token)) {
        const errorDesc = data?.error_description || data?.error || 'Failed to exchange Google authorization code';
        throw new AppError(errorDesc, 401, {
            code: 'GOOGLE_TOKEN_EXCHANGE_FAILED',
        });
    }
    return data;
}
/**
 * Cryptographically verifies a Google ID token via Google's official JWKS endpoint.
 */
export async function verifyGoogleIdToken(idToken) {
    assertGoogleOAuthConfigured();
    let payload;
    try {
        const verified = await jwtVerify(idToken, getGoogleJwks(), {
            issuer: GOOGLE_ISSUERS,
            audience: env.GOOGLE_CLIENT_ID,
        });
        payload = verified.payload;
    }
    catch (error) {
        const errName = error instanceof Error ? error.name : '';
        if (errName === 'JWTExpired') {
            throw new AppError('Google ID token has expired', 401, {
                code: 'GOOGLE_TOKEN_EXPIRED',
            });
        }
        throw new AppError('Invalid Google ID token', 401, {
            code: 'INVALID_GOOGLE_TOKEN',
        });
    }
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '';
    if (!email) {
        throw new AppError('Google account did not provide an email address', 400, {
            code: 'GOOGLE_EMAIL_MISSING',
        });
    }
    if (payload.email_verified !== true) {
        throw new AppError('Google account email is not verified', 403, {
            code: 'GOOGLE_EMAIL_NOT_VERIFIED',
        });
    }
    return {
        authUserId: typeof payload.sub === 'string' ? payload.sub : undefined,
        email,
        name: typeof payload.name === 'string' ? payload.name.trim() : undefined,
        avatar: typeof payload.picture === 'string' ? payload.picture : undefined,
        emailVerified: true,
        provider: 'google',
    };
}
/**
 * Verifies a Google OAuth access token belongs to this app (aud/azp check) and fetches user info.
 */
export async function verifyGoogleAccessToken(accessToken) {
    assertGoogleOAuthConfigured();
    const tokenInfoUrl = new URL(GOOGLE_TOKENINFO_ENDPOINT);
    tokenInfoUrl.searchParams.set('access_token', accessToken);
    const tokenInfoRes = await fetchWithTimeout(tokenInfoUrl.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
    });
    const tokenInfo = await tokenInfoRes.json().catch(() => null);
    if (!tokenInfoRes.ok || !tokenInfo) {
        throw new AppError('Invalid or expired Google access token', 401, {
            code: 'INVALID_GOOGLE_ACCESS_TOKEN',
        });
    }
    const audienceMatches = tokenInfo.aud === env.GOOGLE_CLIENT_ID || tokenInfo.azp === env.GOOGLE_CLIENT_ID;
    if (!audienceMatches) {
        throw new AppError('Google access token was not issued for this application', 401, {
            code: 'GOOGLE_TOKEN_AUDIENCE_MISMATCH',
        });
    }
    const userInfoRes = await fetchWithTimeout(GOOGLE_USERINFO_ENDPOINT, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });
    const userInfo = await userInfoRes.json().catch(() => null);
    if (!userInfoRes.ok || !userInfo?.email) {
        throw new AppError('Failed to fetch verified user profile from Google', 401, {
            code: 'GOOGLE_USERINFO_FAILED',
        });
    }
    if (userInfo.email_verified !== true) {
        throw new AppError('Google account email is not verified', 403, {
            code: 'GOOGLE_EMAIL_NOT_VERIFIED',
        });
    }
    return {
        authUserId: typeof userInfo.sub === 'string' ? userInfo.sub : undefined,
        email: userInfo.email.toLowerCase().trim(),
        name: typeof userInfo.name === 'string' ? userInfo.name.trim() : undefined,
        avatar: typeof userInfo.picture === 'string' ? userInfo.picture : undefined,
        emailVerified: true,
        provider: 'google',
    };
}
/**
 * Syncs verified Google identity into MongoDB, enforces active account status,
 * and issues a signed backend JWT.
 */
export async function completeGoogleLogin(identity) {
    const userDoc = await resolveOrSyncUser(identity);
    if (userDoc.status === 'blocked') {
        throw new AppError('Your account has been blocked. Contact support for assistance.', 403, {
            code: 'ACCOUNT_BLOCKED',
        });
    }
    const token = await signAuthToken(userDoc);
    const safeUser = await UserModel.findById(userDoc._id).select('-managedCoupons').lean();
    return {
        token,
        user: safeUser,
    };
}
