import path from 'path';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { getUserProfile } from '../users/user.service.js';
import { createSellerProduct, deleteSellerProduct, getSellerEarnings, getSellerProductById, listSellerProductReviews, listSellerProducts, listSellerSales, updateSellerProduct, updateSellerProfile, } from './seller.service.js';
import { createProductSchema } from './seller.validation.js';
function getServerBaseUrl(req) {
    if (env.SERVER_URL) {
        return env.SERVER_URL.replace(/\/$/, '');
    }
    const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || req.get('host');
    if (host) {
        const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
        const protocol = forwardedProto || req.protocol || (process.env.VERCEL ? 'https' : 'http');
        return `${protocol}://${host}`;
    }
    return `http://localhost:${env.PORT}`;
}
function parseTagsField(rawTags) {
    if (Array.isArray(rawTags))
        return rawTags;
    if (typeof rawTags !== 'string' || !rawTags.trim())
        return undefined;
    try {
        const parsed = JSON.parse(rawTags);
        if (Array.isArray(parsed))
            return parsed;
    }
    catch {
        // Fallback to comma-separated tags
    }
    return rawTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
}
function parsePreviewImagesField(rawImages) {
    if (Array.isArray(rawImages))
        return rawImages;
    if (typeof rawImages !== 'string' || !rawImages.trim())
        return [];
    try {
        const parsed = JSON.parse(rawImages);
        if (Array.isArray(parsed))
            return parsed;
    }
    catch {
        // Single URL string
    }
    return [rawImages.trim()];
}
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
    const payload = { ...req.body };
    const uploaded = req.files && typeof req.files === 'object' ? req.files : null;
    if (uploaded) {
        const productFiles = [
            ...(Array.isArray(uploaded.files) ? uploaded.files : []),
            ...(Array.isArray(uploaded.file) ? uploaded.file : []),
        ];
        if (productFiles.length > 0) {
            const primaryFile = productFiles[0];
            if (!payload.fileKey) {
                payload.fileKey = primaryFile.filename;
            }
            if (payload.fileSize === undefined) {
                payload.fileSize = productFiles.reduce((sum, f) => sum + (f.size || 0), 0);
            }
            if (!payload.fileType) {
                payload.fileType = path.extname(primaryFile.originalname).replace('.', '').toLowerCase() || 'bin';
            }
        }
        const previewFiles = [
            ...(Array.isArray(uploaded.thumbnail) ? uploaded.thumbnail : []),
            ...(Array.isArray(uploaded.previewImage) ? uploaded.previewImage : []),
            ...(Array.isArray(uploaded.previewImages) ? uploaded.previewImages : []),
        ];
        const existingPreviewUrls = parsePreviewImagesField(payload.previewImages);
        if (previewFiles.length > 0) {
            const baseUrl = getServerBaseUrl(req);
            const uploadedUrls = previewFiles.map((f) => `${baseUrl}/uploads/previews/${encodeURIComponent(f.filename)}`);
            payload.previewImages = [...existingPreviewUrls, ...uploadedUrls];
        }
        else if (payload.previewImages !== undefined) {
            payload.previewImages = existingPreviewUrls;
        }
        const parsedTags = parseTagsField(payload.tags);
        if (parsedTags !== undefined) {
            payload.tags = parsedTags;
        }
    }
    const validatedInput = createProductSchema.parse(payload);
    const product = await createSellerProduct(req.user._id, validatedInput);
    return sendSuccess(res, product, {
        statusCode: 201,
        message: 'Product created and submitted for admin approval',
    });
});
export const getSellerProductsController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const result = await listSellerProducts(req.user._id, pagination, status, search);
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
    const result = await listSellerSales(req.user._id, pagination, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    return sendPaginated(res, result);
});
export const getSellerEarningsController = asyncHandler(async (req, res) => {
    const earnings = await getSellerEarnings(req.user._id, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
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
