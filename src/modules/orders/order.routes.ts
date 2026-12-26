import { Router } from 'express';
import { validate } from '../../middlewares/validate';
import { verifyToken } from '../auth/auth.middleware';
import {
  cancelOrderController,
  getMyOrdersController,
  getOrderByIdController,
  signDownloadController,
  streamSignedDownloadController,
} from './order.controller';
import { verifyOrderOwnership } from './order.middleware';
import {
  downloadFileQuerySchema,
  downloadSignParamsSchema,
  orderIdParamSchema,
} from './order.validation';

const router = Router();

// Signed download execution (authorized via HMAC-signed short-lived token)
router.get('/download', validate({ query: downloadFileQuerySchema }), streamSignedDownloadController);

// Buyer's own orders
router.get('/my', verifyToken, getMyOrdersController);

// Generate temporary signed download URL (paid buyer only)
router.get(
  '/:orderId/download/:productId',
  verifyToken,
  validate({ params: downloadSignParamsSchema }),
  verifyOrderOwnership,
  signDownloadController
);

// Single order details (ownership checked)
router.get(
  '/:id',
  verifyToken,
  validate({ params: orderIdParamSchema }),
  verifyOrderOwnership,
  getOrderByIdController
);

// Cancel pending order
router.patch(
  '/:id/cancel',
  verifyToken,
  validate({ params: orderIdParamSchema }),
  verifyOrderOwnership,
  cancelOrderController
);

export const orderRoutes = router;
