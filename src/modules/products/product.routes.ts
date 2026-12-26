import { Router } from 'express';
import { validate } from '../../middlewares/validate';
import { optionalVerifyToken } from '../auth/auth.middleware';
import {
  getFeaturedProductsController,
  getProductByIdController,
  getPublicProductsController,
  getTrendingProductsController,
} from './product.controller';
import { productIdParamSchema, productQuerySchema } from './product.validation';

const router = Router();

router.get('/', validate({ query: productQuerySchema }), getPublicProductsController);
router.get('/featured', getFeaturedProductsController);
router.get('/trending', getTrendingProductsController);
router.get(
  '/:id',
  optionalVerifyToken,
  validate({ params: productIdParamSchema }),
  getProductByIdController
);

export const productRoutes = router;
