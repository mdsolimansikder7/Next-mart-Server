import { Router } from 'express';
import { verifyToken } from './auth.middleware';
import { getCurrentSessionUser } from './auth.controller';

const router = Router();

// Returns the MongoDB-backed authenticated user profile & authoritative role
router.get('/me', verifyToken, getCurrentSessionUser);

export const authRoutes = router;
