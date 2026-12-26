import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { parsePagination, sendPaginated, sendSuccess } from '../../utils/apiResponse';
import {
  cancelPendingOrder,
  generateSignedDownloadLink,
  getBuyerOrderById,
  listBuyerOrders,
  resolveDownloadFile,
} from './order.service';

export const getMyOrdersController = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req.query as Record<string, unknown>);
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const result = await listBuyerOrders(req.user!._id, pagination, status);
  return sendPaginated(res, result);
});

export const getOrderByIdController = asyncHandler(async (req: Request, res: Response) => {
  const order = await getBuyerOrderById(req.params.id);
  return sendSuccess(res, order);
});

export const signDownloadController = asyncHandler(async (req: Request, res: Response) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const signed = await generateSignedDownloadLink(
    req.user!._id,
    req.params.orderId,
    req.params.productId,
    baseUrl
  );
  return sendSuccess(res, signed, { message: 'Temporary download URL generated' });
});

export const streamSignedDownloadController = asyncHandler(async (req: Request, res: Response) => {
  const token = String(req.query.token);
  const { filePath, downloadName } = await resolveDownloadFile(token);
  res.setHeader('Cache-Control', 'no-store');
  return res.download(filePath, downloadName);
});

export const cancelOrderController = asyncHandler(async (req: Request, res: Response) => {
  const order = await cancelPendingOrder(req.user!._id, req.params.id);
  return sendSuccess(res, order, { message: 'Pending order cancelled' });
});
