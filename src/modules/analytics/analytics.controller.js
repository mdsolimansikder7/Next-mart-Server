import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getAdminStats, getBuyerStats, getSellerStats } from './analytics.service.js';
export const getBuyerStatsController = asyncHandler(async (req, res) => {
    const stats = await getBuyerStats(req.user._id);
    return sendSuccess(res, stats);
});
export const getSellerStatsController = asyncHandler(async (req, res) => {
    const stats = await getSellerStats(req.user._id);
    return sendSuccess(res, stats);
});
export const getAdminStatsController = asyncHandler(async (_req, res) => {
    const stats = await getAdminStats();
    return sendSuccess(res, stats);
});
