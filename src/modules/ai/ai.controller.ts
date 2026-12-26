import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import { recommendProductsWithAi } from './ai.service';

export const aiRecommendController = asyncHandler(async (req: Request, res: Response) => {
  const result = await recommendProductsWithAi(req.body.query);
  return sendSuccess(res, result, { message: 'Recommendations generated successfully' });
});
