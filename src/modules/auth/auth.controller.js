import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { UserModel } from '../users/user.model.js';
import { AppError } from '../../utils/AppError.js';
export const getCurrentSessionUser = asyncHandler(async (req, res) => {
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
