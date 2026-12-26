import path from 'path';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { getUserProfile } from '../users/user.service.js';
import { createSellerProduct, deleteSellerProduct, getSellerEarnings, getSellerProductById, listSellerProductReviews, listSellerProducts, listSellerSales, updateSellerProduct, updateSellerProfile, } from './seller.service.js';
export const uploadPrivateProductFileController = asyncHandler(async (req, res) => {
    if (!req.file) {
        throw new AppError('Digital product file is required', 400);
    }
    const ext = path.extname(req.file.originalname).replace('.', '').toLowerCase() || 'bin';
    return sendSuccess(res, {
        fileKey: req.file.filename,
        originalName: req.file.originalname,
        fileType: ext,
        fileSize: req.file.size,
    }, { statusCode: 201, message: 'File uploaded to private storage' });
});
export const createSellerProductController = asyncHandler(async (req, res) => {
    const product = await createSellerProduct(req.user._id, req.body);
    return sendSuccess(res, product, {
        statusCode: 201,
        message: 'Product created and submitted for admin approval',
    });
});
export const getSellerProductsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const result = await listSellerProducts(req.user._id, pagination, status);
    return sendPaginated(res, result);
});
export const getSellerProductByIdController = asyncHandler(async (req, res) => {
    const product = await getSellerProductById(req.user._id, req.params.id);
    return sendSuccess(res, product);
});
export const updateSellerProductController = asyncHandler(async (req, res) => {
    const { product, movedToPending } = await updateSellerProduct(req.user._id, req.params.id, req.body);
    return sendSuccess(res, product, {
        message: movedToPending
            ? 'Product updated and moved to pending review due to significant changes'
            : 'Product updated successfully',
    });
});
export const deleteSellerProductController = asyncHandler(async (req, res) => {
    const result = await deleteSellerProduct(req.user._id, req.params.id);
    return sendSuccess(res, result, {
        message: result.archived
            ? 'Product has past sales and was archived to protect buyer downloads'
            : 'Product deleted successfully',
    });
});
export const getSellerSalesController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await listSellerSales(req.user._id, pagination);
    return sendPaginated(res, result);
});
export const getSellerEarningsController = asyncHandler(async (req, res) => {
    const earnings = await getSellerEarnings(req.user._id);
    return sendSuccess(res, earnings);
});
export const getSellerReviewsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const result = await listSellerProductReviews(req.user._id, pagination);
    return sendPaginated(res, result);
});
export const getSellerProfileController = asyncHandler(async (req, res) => {
    const profile = await getUserProfile(req.user._id);
    return sendSuccess(res, profile);
});
export const updateSellerProfileController = asyncHandler(async (req, res) => {
    const updated = await updateSellerProfile(req.user._id, req.body);
    return sendSuccess(res, updated, { message: 'Seller profile updated successfully' });
});
