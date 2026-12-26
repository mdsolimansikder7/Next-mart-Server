import { Router } from 'express';
import { verifyAdmin, verifySeller, verifyToken } from '../auth/auth.middleware';
import {
  getAdminStatsController,
  getBuyerStatsController,
  getSellerStatsController,
} from './analytics.controller';

const router = Router();

router.get('/buyer', verifyToken, getBuyerStatsController);
router.get('/seller', verifyToken, verifySeller, getSellerStatsController);
router.get('/admin', verifyToken, verifyAdmin, getAdminStatsController);

export const analyticsRoutes = router;
