import { verifyOwnership } from '../auth/auth.middleware.js';
import { ReviewModel } from './review.model.js';
export const verifyReviewOwnership = verifyOwnership(async (req) => {
    const review = await ReviewModel.findById(req.params.id).select('userId').lean();
    return review ? review.userId.toString() : null;
}, { allowAdmin: false, resourceName: 'review' });
