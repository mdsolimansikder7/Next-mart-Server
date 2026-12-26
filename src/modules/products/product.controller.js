import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { getFeaturedProducts, getProductById, getTrendingProducts, listPublicProducts, } from './product.service.js';
export const getPublicProductsController = asyncHandler(async (req, res) => {
    const result = await listPublicProducts(req.query);
    return sendPaginated(res, result);
});
export const getFeaturedProductsController = asyncHandler(async (_req, res) => {
    const products = await getFeaturedProducts();
    return sendSuccess(res, products);
});
export const getTrendingProductsController = asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit) || 8;
    const products = await getTrendingProducts(limit);
    return sendSuccess(res, products);
});
export const getProductByIdController = asyncHandler(async (req, res) => {
    const product = await getProductById(req.params.id, req.user);
    return sendSuccess(res, product);
});
