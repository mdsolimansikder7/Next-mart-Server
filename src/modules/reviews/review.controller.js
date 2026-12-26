import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { createReview, deleteReview, getEligibleProductsForReview, getLatestPublicReviews, getMyReviews, getProductReviews, updateReview, } from './review.service.js';
export const getLatestReviewsController = asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit) || 10;
    const reviews = await getLatestPublicReviews(limit);
    return sendSuccess(res, reviews);
});
export const getProductReviewsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await getProductReviews(req.params.productId, pagination);
    return sendPaginated(res, result);
});
export const getMyReviewsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await getMyReviews(req.user._id, pagination);
    return sendPaginated(res, result);
});
export const getEligibleProductsController = asyncHandler(async (req, res) => {
    const products = await getEligibleProductsForReview(req.user._id);
    return sendSuccess(res, products, { message: 'Eligible products retrieved' });
});
export const createReviewController = asyncHandler(async (req, res) => {
    const review = await createReview(req.user._id, req.body);
    return sendSuccess(res, review, { statusCode: 201, message: 'Review submitted successfully' });
});
export const updateReviewController = asyncHandler(async (req, res) => {
    const review = await updateReview(req.params.id, req.body);
    return sendSuccess(res, review, { message: 'Review updated successfully' });
});
export const deleteReviewController = asyncHandler(async (req, res) => {
    await deleteReview(req.params.id);
    return sendSuccess(res, null, { message: 'Review deleted successfully' });
});
