import { Router } from 'express';
import { verifyAdmin, verifySeller, verifyToken } from '../auth/auth.middleware.js';
import { getAdminStatsController, getBuyerStatsController, getSellerStatsController, } from './analytics.controller.js';
const router = Router();
router.get('/buyer', verifyToken, getBuyerStatsController);
router.get('/seller', verifyToken, verifySeller, getSellerStatsController);
router.get('/admin', verifyToken, verifyAdmin, getAdminStatsController);
export const analyticsRoutes = router;
