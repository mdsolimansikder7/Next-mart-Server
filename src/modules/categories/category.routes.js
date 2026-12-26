import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { verifyAdmin, verifyToken } from '../auth/auth.middleware.js';
import { createCategoryController, deleteCategoryController, getCategoriesController, updateCategoryController, } from './category.controller.js';
import { categoryIdParamSchema, createCategorySchema, updateCategorySchema, } from './category.validation.js';
const router = Router();
// Public
router.get('/', getCategoriesController);
// Admin-only category management
router.post('/', verifyToken, verifyAdmin, validate({ body: createCategorySchema }), createCategoryController);
router.patch('/:id', verifyToken, verifyAdmin, validate({ params: categoryIdParamSchema, body: updateCategorySchema }), updateCategoryController);
router.delete('/:id', verifyToken, verifyAdmin, validate({ params: categoryIdParamSchema }), deleteCategoryController);
export const categoryRoutes = router;
