import { Request } from 'express';
import { verifyOwnership } from '../auth/auth.middleware';
import { ReviewModel } from './review.model';

export const verifyReviewOwnership = verifyOwnership(
  async (req: Request) => {
    const review = await ReviewModel.findById(req.params.id).select('userId').lean();
    return review ? review.userId.toString() : null;
  },
  { allowAdmin: false, resourceName: 'review' }
);
