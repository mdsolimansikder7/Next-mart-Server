import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { cancelPendingOrder, generateSignedDownloadLink, getBuyerOrderById, listBuyerOrders, resolveDownloadFile, } from './order.service.js';
export const getMyOrdersController = asyncHandler(async (req, res) => {
    const pagination = parsePagination(req.query);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const result = await listBuyerOrders(req.user._id, pagination, status, search);
    return sendPaginated(res, result);
});
export const getOrderByIdController = asyncHandler(async (req, res) => {
    const order = await getBuyerOrderById(req.params.id);
    return sendSuccess(res, order);
});
export const signDownloadController = asyncHandler(async (req, res) => {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const signed = await generateSignedDownloadLink(req.user._id, req.params.orderId, req.params.productId, baseUrl);
    return sendSuccess(res, signed, { message: 'Temporary download URL generated' });
});
export const streamSignedDownloadController = asyncHandler(async (req, res) => {
    const token = String(req.query.token);
    const { filePath, downloadName } = await resolveDownloadFile(token);
    res.setHeader('Cache-Control', 'no-store');
    return res.download(filePath, downloadName);
});
export const cancelOrderController = asyncHandler(async (req, res) => {
    const order = await cancelPendingOrder(req.user._id, req.params.id);
    return sendSuccess(res, order, { message: 'Pending order cancelled' });
});
