import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import { getAdminStats, getBuyerStats, getSellerStats } from './analytics.service';

export const getBuyerStatsController = asyncHandler(async (req: Request, res: Response) => {
  const stats = await getBuyerStats(req.user!._id);
  return sendSuccess(res, stats);
});

export const getSellerStatsController = asyncHandler(async (req: Request, res: Response) => {
  const stats = await getSellerStats(req.user!._id);
  return sendSuccess(res, stats);
});

export const getAdminStatsController = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await getAdminStats();
  return sendSuccess(res, stats);
});
