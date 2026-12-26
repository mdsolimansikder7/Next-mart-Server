import { Router } from 'express';
import { strictRateLimiter } from '../../middlewares/rateLimiter.js';
import { validate } from '../../middlewares/validate.js';
import { verifyToken } from './auth.middleware.js';
import { getCurrentSessionUser, getGoogleAuthUrl, googleTokenLogin, handleGoogleAuthCallback, initiateGoogleAuth, loginUser, logoutUser, registerUser, } from './auth.controller.js';
import { googleInitQuerySchema, googleTokenLoginSchema, loginSchema, registerSchema, } from './auth.validation.js';
const router = Router();
// Email & password registration (strictly defaults to Buyer role) and login
router.post('/register', strictRateLimiter, validate({ body: registerSchema }), registerUser);
router.post('/login', strictRateLimiter, validate({ body: loginSchema }), loginUser);
// Returns the MongoDB-backed authenticated user profile & authoritative role
router.get('/me', verifyToken, getCurrentSessionUser);
// Google OAuth 2.0 Authorization Code + PKCE flow (redirect-based "Continue with Google")
router.get('/google', strictRateLimiter, validate({ query: googleInitQuerySchema }), initiateGoogleAuth);
router.get('/google/url', strictRateLimiter, validate({ query: googleInitQuerySchema }), getGoogleAuthUrl);
router.get('/google/callback', strictRateLimiter, handleGoogleAuthCallback);
// Direct Google ID Token / Access Token login (Google Identity Services / @react-oauth/google)
router.post('/google', strictRateLimiter, validate({ body: googleTokenLoginSchema }), googleTokenLogin);
router.post('/google/token', strictRateLimiter, validate({ body: googleTokenLoginSchema }), googleTokenLogin);
// Clears HttpOnly auth cookie
router.post('/logout', logoutUser);
export const authRoutes = router;
