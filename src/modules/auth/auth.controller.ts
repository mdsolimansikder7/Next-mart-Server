import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import { UserModel } from '../users/user.model';
import { AppError } from '../../utils/AppError';

export const getCurrentSessionUser = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }

  const user = await UserModel.findById(req.user._id)
    .select('-managedCoupons')
    .lean();

  if (!user) {
    throw new AppError('User not found', 404);
  }

  return sendSuccess(res, user, { message: 'Authenticated user retrieved' });
});
