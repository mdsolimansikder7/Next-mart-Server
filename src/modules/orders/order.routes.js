import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { verifyToken } from '../auth/auth.middleware.js';
import { cancelOrderController, getMyOrdersController, getOrderByIdController, signDownloadController, streamSignedDownloadController, } from './order.controller.js';
import { verifyOrderOwnership } from './order.middleware.js';
import { downloadFileQuerySchema, downloadSignParamsSchema, orderIdParamSchema, } from './order.validation.js';
const router = Router();
// Signed download execution (authorized via HMAC-signed short-lived token)
router.get('/download', validate({ query: downloadFileQuerySchema }), streamSignedDownloadController);
// Buyer's own orders
router.get('/my', verifyToken, getMyOrdersController);
// Generate temporary signed download URL (paid buyer only)
router.get('/:orderId/download', verifyToken, validate({ params: downloadSignParamsSchema }), verifyOrderOwnership, signDownloadController);
router.get('/:orderId/download/:productId', verifyToken, validate({ params: downloadSignParamsSchema }), verifyOrderOwnership, signDownloadController);
// Single order details (ownership checked)
router.get('/:id', verifyToken, validate({ params: orderIdParamSchema }), verifyOrderOwnership, getOrderByIdController);
// Cancel pending order
router.patch('/:id/cancel', verifyToken, validate({ params: orderIdParamSchema }), verifyOrderOwnership, cancelOrderController);
export const orderRoutes = router;
