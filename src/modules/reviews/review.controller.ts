import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { parsePagination, sendPaginated, sendSuccess } from '../../utils/apiResponse';
import {
  createReview,
  deleteReview,
  getLatestPublicReviews,
  getMyReviews,
  getProductReviews,
  updateReview,
} from './review.service';

export const getLatestReviewsController = asyncHandler(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit) || 10;
  const reviews = await getLatestPublicReviews(limit);
  return sendSuccess(res, reviews);
});

export const getProductReviewsController = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req.query as Record<string, unknown>);
  const result = await getProductReviews(req.params.productId, pagination);
  return sendPaginated(res, result);
});

export const getMyReviewsController = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req.query as Record<string, unknown>);
  const result = await getMyReviews(req.user!._id, pagination);
  return sendPaginated(res, result);
});

export const createReviewController = asyncHandler(async (req: Request, res: Response) => {
  const review = await createReview(req.user!._id, req.body);
  return sendSuccess(res, review, { statusCode: 201, message: 'Review submitted successfully' });
});

export const updateReviewController = asyncHandler(async (req: Request, res: Response) => {
  const review = await updateReview(req.params.id, req.body);
  return sendSuccess(res, review, { message: 'Review updated successfully' });
});

export const deleteReviewController = asyncHandler(async (req: Request, res: Response) => {
  await deleteReview(req.params.id);
  return sendSuccess(res, null, { message: 'Review deleted successfully' });
});
