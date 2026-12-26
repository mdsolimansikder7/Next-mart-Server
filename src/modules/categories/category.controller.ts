import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import {
  createCategory,
  deleteCategory,
  listPublicCategories,
  updateCategory,
} from './category.service';

export const getCategoriesController = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await listPublicCategories();
  return sendSuccess(res, categories);
});

export const createCategoryController = asyncHandler(async (req: Request, res: Response) => {
  const category = await createCategory(req.body);
  return sendSuccess(res, category, { statusCode: 201, message: 'Category created' });
});

export const updateCategoryController = asyncHandler(async (req: Request, res: Response) => {
  const category = await updateCategory(req.params.id, req.body);
  return sendSuccess(res, category, { message: 'Category updated' });
});

export const deleteCategoryController = asyncHandler(async (req: Request, res: Response) => {
  await deleteCategory(req.params.id);
  return sendSuccess(res, null, { message: 'Category deleted' });
});
