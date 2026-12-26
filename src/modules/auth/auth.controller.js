import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { UserModel } from '../users/user.model.js';
import { AppError } from '../../utils/AppError.js';
import { AUTH_COOKIE_NAME, getAuthCookieOptions, getClearAuthCookieOptions, hashPassword, signAuthToken, verifyPassword } from './auth.service.js';
import { GOOGLE_OAUTH_STATE_COOKIE, buildFailureRedirectUrl, buildSuccessRedirectUrl, completeGoogleLogin, createGoogleAuthRequest, exchangeGoogleCodeForTokens, getClearOAuthStateCookieOptions, getGoogleCallbackUrl, getOAuthStateCookieOptions, verifyGoogleAccessToken, verifyGoogleIdToken, verifyGoogleOAuthState, } from './google.service.js';
export const registerUser = asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase().trim();
    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
        throw new AppError('An account with this email already exists.', 409, { code: 'EMAIL_EXISTS' });
    }
    const avatar = (req.body.image || req.body.avatar || '').trim() || undefined;
    // Strictly assign default Buyer role — users can never self-grant Seller or Admin on registration
    const passwordHash = hashPassword(req.body.password);
    const created = await UserModel.create({
        name: req.body.name.trim(),
        email,
        passwordHash,
        avatar,
        provider: 'credentials',
        role: 'buyer',
        status: 'active',
        sellerApplication: { status: 'none' },
        verification: {
            emailVerified: false,
            isVerifiedCreator: false,
        },
    });
    const token = await signAuthToken(created);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    const user = created.toObject();
    delete user.passwordHash;
    delete user.managedCoupons;
    return sendSuccess(res, { token, user }, { statusCode: 201, message: 'Account created successfully' });
});
export const loginUser = asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase().trim();
    const user = await UserModel.findOne({ email }).select('+passwordHash');
    if (!user || !user.passwordHash || !verifyPassword(req.body.password, user.passwordHash)) {
        throw new AppError('Invalid email or password.', 401, { code: 'INVALID_CREDENTIALS' });
    }
    if (user.status === 'blocked') {
        throw new AppError('Your account has been blocked. Contact support for assistance.', 403, { code: 'ACCOUNT_BLOCKED' });
    }
    const token = await signAuthToken(user);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    const safeUser = user.toObject();
    delete safeUser.passwordHash;
    delete safeUser.managedCoupons;
    return sendSuccess(res, { token, user: safeUser }, { message: 'Logged in successfully' });
});
export const getCurrentSessionUser = asyncHandler(async (req, res) => {
    if (!req.user) {
        throw new AppError('Authentication required', 401);
    }
    const user = await UserModel.findById(req.user._id)
        .select('-managedCoupons')
        .lean();
    if (!user) {
        throw new AppError('User not found', 404);
    }
    return sendSuccess(res, user, { message: 'Authenticated user retrieved' });
});
/**
 * GET /api/auth/google
 * Starts the Google OAuth 2.0 Authorization Code + PKCE flow and redirects to Google consent screen.
 */
export const initiateGoogleAuth = asyncHandler(async (req, res) => {
    const redirectParam = typeof req.query.redirect === 'string'
        ? req.query.redirect
        : typeof req.query.callbackUrl === 'string'
            ? req.query.callbackUrl
            : undefined;
    const { authUrl, stateCookieToken } = await createGoogleAuthRequest(req, redirectParam);
    res.cookie(GOOGLE_OAUTH_STATE_COOKIE, stateCookieToken, getOAuthStateCookieOptions());
    return res.redirect(302, authUrl);
});
/**
 * GET /api/auth/google/url
 * Returns the Google OAuth consent URL as JSON while setting the PKCE/state cookie.
 */
export const getGoogleAuthUrl = asyncHandler(async (req, res) => {
    const redirectParam = typeof req.query.redirect === 'string'
        ? req.query.redirect
        : typeof req.query.callbackUrl === 'string'
            ? req.query.callbackUrl
            : undefined;
    const { authUrl, stateCookieToken, callbackUrl } = await createGoogleAuthRequest(req, redirectParam);
    res.cookie(GOOGLE_OAUTH_STATE_COOKIE, stateCookieToken, getOAuthStateCookieOptions());
    return sendSuccess(res, { authUrl, callbackUrl }, { message: 'Google OAuth URL generated' });
});
/**
 * GET /api/auth/google/callback
 * Handles Google OAuth redirect, verifies state & Google token, syncs MongoDB user,
 * sets HttpOnly JWT cookie, and redirects back to the frontend.
 */
export const handleGoogleAuthCallback = async (req, res) => {
    const stateCookieToken = req.cookies?.[GOOGLE_OAUTH_STATE_COOKIE];
    res.clearCookie(GOOGLE_OAUTH_STATE_COOKIE, getClearOAuthStateCookieOptions());
    try {
        const googleError = typeof req.query.error === 'string' ? req.query.error : undefined;
        if (googleError) {
            const description = typeof req.query.error_description === 'string'
                ? req.query.error_description
                : 'Google sign-in was cancelled or denied';
            return res.redirect(302, buildFailureRedirectUrl(googleError, description));
        }
        const code = typeof req.query.code === 'string' ? req.query.code : '';
        const returnedState = typeof req.query.state === 'string' ? req.query.state : '';
        if (!code) {
            return res.redirect(302, buildFailureRedirectUrl('MISSING_OAUTH_CODE', 'Missing authorization code from Google'));
        }
        const oauthState = await verifyGoogleOAuthState(stateCookieToken, returnedState);
        const callbackUrl = oauthState.callbackUrl || getGoogleCallbackUrl(req);
        const tokenResponse = await exchangeGoogleCodeForTokens({
            code,
            codeVerifier: oauthState.codeVerifier,
            callbackUrl,
        });
        const identity = tokenResponse.id_token
            ? await verifyGoogleIdToken(tokenResponse.id_token)
            : await verifyGoogleAccessToken(tokenResponse.access_token);
        const { token } = await completeGoogleLogin(identity);
        res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
        return res.redirect(302, buildSuccessRedirectUrl(token, oauthState.redirectUrl));
    }
    catch (error) {
        const errCode = error instanceof AppError && error.code ? error.code : 'GOOGLE_AUTH_FAILED';
        const errMessage = error instanceof AppError
            ? error.message
            : 'Google authentication failed. Please try again.';
        return res.redirect(302, buildFailureRedirectUrl(errCode, errMessage));
    }
};
/**
 * POST /api/auth/google (and POST /api/auth/google/token)
 * Direct token exchange for Google Identity Services / @react-oauth/google / mobile clients.
 * Accepts { idToken }, { credential }, or { accessToken }.
 */
export const googleTokenLogin = asyncHandler(async (req, res) => {
    const rawIdToken = req.body.idToken || req.body.credential;
    const rawAccessToken = req.body.accessToken;
    const identity = rawIdToken
        ? await verifyGoogleIdToken(rawIdToken)
        : await verifyGoogleAccessToken(rawAccessToken);
    const { token, user } = await completeGoogleLogin(identity);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    return sendSuccess(res, { token, user }, { message: 'Google authentication successful' });
});
/**
 * POST /api/auth/logout
 * Clears the backend HttpOnly authentication cookie.
 */
export const logoutUser = asyncHandler(async (_req, res) => {
    res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
    return sendSuccess(res, null, { message: 'Logged out successfully' });
});
