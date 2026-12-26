import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import {
  addToWishlist,
  getFeaturedCreators,
  getSellerApplicationStatus,
  getUserProfile,
  getUserWishlist,
  removeFromWishlist,
  submitSellerApplication,
  updateUserProfile,
} from './user.service';

export const getProfileController = asyncHandler(async (req: Request, res: Response) => {
  const profile = await getUserProfile(req.user!._id);
  return sendSuccess(res, profile);
});

export const updateProfileController = asyncHandler(async (req: Request, res: Response) => {
  const updated = await updateUserProfile(req.user!._id, req.body);
  return sendSuccess(res, updated, { message: 'Profile updated successfully' });
});

export const getWishlistController = asyncHandler(async (req: Request, res: Response) => {
  const wishlist = await getUserWishlist(req.user!._id);
  return sendSuccess(res, wishlist);
});

export const addToWishlistController = asyncHandler(async (req: Request, res: Response) => {
  const wishlist = await addToWishlist(req.user!._id, req.params.productId);
  return sendSuccess(res, wishlist, { statusCode: 201, message: 'Added to wishlist' });
});

export const removeFromWishlistController = asyncHandler(async (req: Request, res: Response) => {
  const wishlist = await removeFromWishlist(req.user!._id, req.params.productId);
  return sendSuccess(res, wishlist, { message: 'Removed from wishlist' });
});

export const applyForSellerController = asyncHandler(async (req: Request, res: Response) => {
  const application = await submitSellerApplication(req.user!._id, req.body);
  return sendSuccess(res, application, {
    statusCode: 201,
    message: 'Seller application submitted and pending review',
  });
});

export const getSellerApplicationController = asyncHandler(async (req: Request, res: Response) => {
  const status = await getSellerApplicationStatus(req.user!._id);
  return sendSuccess(res, status);
});

export const getFeaturedCreatorsController = asyncHandler(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit) || 6;
  const creators = await getFeaturedCreators(limit);
  return sendSuccess(res, creators);
});
