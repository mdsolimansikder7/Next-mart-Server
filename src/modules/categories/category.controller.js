import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { createCategory, deleteCategory, listPublicCategories, updateCategory, } from './category.service.js';
export const getCategoriesController = asyncHandler(async (_req, res) => {
    const categories = await listPublicCategories();
    return sendSuccess(res, categories);
});
export const createCategoryController = asyncHandler(async (req, res) => {
    const category = await createCategory(req.body);
    return sendSuccess(res, category, { statusCode: 201, message: 'Category created' });
});
export const updateCategoryController = asyncHandler(async (req, res) => {
    const category = await updateCategory(req.params.id, req.body);
    return sendSuccess(res, category, { message: 'Category updated' });
});
export const deleteCategoryController = asyncHandler(async (req, res) => {
    await deleteCategory(req.params.id);
    return sendSuccess(res, null, { message: 'Category deleted' });
});
