import { Router } from 'express';
import { verifyToken } from './auth.middleware.js';
import { getCurrentSessionUser } from './auth.controller.js';
const router = Router();
// Returns the MongoDB-backed authenticated user profile & authoritative role
router.get('/me', verifyToken, getCurrentSessionUser);
export const authRoutes = router;
