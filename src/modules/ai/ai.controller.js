import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { recommendProductsWithAi } from './ai.service.js';
export const aiRecommendController = asyncHandler(async (req, res) => {
    const result = await recommendProductsWithAi(req.body.query);
    return sendSuccess(res, result, { message: 'Recommendations generated successfully' });
});
