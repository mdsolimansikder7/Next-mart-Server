import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import {
  getFeaturedProducts,
  getProductById,
  getTrendingProducts,
  listPublicProducts,
  PublicProductFilters,
} from './product.service';

export const getPublicProductsController = asyncHandler(async (req: Request, res: Response) => {
  const result = await listPublicProducts(req.query as unknown as PublicProductFilters);
  return sendPaginated(res, result);
});

export const getFeaturedProductsController = asyncHandler(async (_req: Request, res: Response) => {
  const products = await getFeaturedProducts();
  return sendSuccess(res, products);
});

export const getTrendingProductsController = asyncHandler(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit) || 8;
  const products = await getTrendingProducts(limit);
  return sendSuccess(res, products);
});

export const getProductByIdController = asyncHandler(async (req: Request, res: Response) => {
  const product = await getProductById(req.params.id, req.user);
  return sendSuccess(res, product);
});
