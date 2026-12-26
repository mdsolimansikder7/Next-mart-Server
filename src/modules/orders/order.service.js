import fs from 'fs';
import path from 'path';
import { AppError } from '../../utils/AppError.js';
import { resolvePrivateFilePath } from '../../utils/fileStorage.js';
import { createSignedDownloadToken, verifySignedDownloadToken } from '../../utils/signedUrl.js';
import { ProductModel } from '../products/product.model.js';
import { OrderModel } from './order.model.js';
export async function listBuyerOrders(buyerId, pagination, status, search) {
    const filter = { buyerId };
    if (status && ['pending', 'paid', 'failed', 'expired', 'cancelled'].includes(status)) {
        filter.status = status;
    }
    if (search?.trim()) {
        const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        filter.$or = [{ orderNumber: regex }, { 'items.name': regex }];
    }
    const [rawData, total] = await Promise.all([
        OrderModel.find(filter)
            .select('-items.fileKey')
            .populate('items.productId', 'name slug previewImages fileType version')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        OrderModel.countDocuments(filter),
    ]);
    const data = rawData.map((order) => ({
        ...order,
        id: order._id.toString(),
        productName: (order.items || []).map((item) => item.name).filter(Boolean).join(', '),
    }));
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
export async function getBuyerOrderById(orderId) {
    const order = await OrderModel.findById(orderId)
        .select('-items.fileKey')
        .populate('items.productId', 'name slug previewImages fileType version updateLog')
        .lean();
    if (!order) {
        throw new AppError('Order not found', 404);
    }
    return order;
}
/**
 * Generates a temporary HMAC-signed download URL for a paid buyer.
 * Never exposes raw fileKey directly.
 */
export async function generateSignedDownloadLink(buyerId, orderId, productId, baseUrl) {
    const order = await OrderModel.findOne({
        _id: orderId,
        buyerId,
        status: 'paid',
        downloadAccessGranted: true,
    }).select('+items.fileKey');
    if (!order) {
        throw new AppError('Paid order with download access not found', 403, {
            code: 'DOWNLOAD_ACCESS_DENIED',
        });
    }
    const orderItem = productId
        ? order.items.find((item) => item.productId.toString() === productId)
        : order.items[0];
    if (!orderItem) {
        throw new AppError('Product not found in this order', 404);
    }
    const resolvedProductId = orderItem.productId.toString();
    // Prefer the latest approved product fileKey if still available, else fallback to snapshot
    const product = await ProductModel.findById(resolvedProductId).select('+fileKey name fileType').lean();
    const fileKey = product?.fileKey || orderItem.fileKey;
    if (!fileKey) {
        throw new AppError('Digital file is not available for this product', 404);
    }
    const { token, expiresAt } = createSignedDownloadToken({
        orderId: order._id.toString(),
        productId: resolvedProductId,
        buyerId: buyerId.toString(),
        fileKey,
    });
    const signedUrl = `${baseUrl}/api/orders/download?token=${encodeURIComponent(token)}`;
    return {
        url: signedUrl,
        downloadUrl: signedUrl,
        expiresAt,
        fileName: `${(product?.name || orderItem.name).replace(/[^a-zA-Z0-9-_]/g, '_')}.${orderItem.fileType}`,
    };
}
/**
 * Validates the signed download token and verifies the order is still paid before streaming the private file.
 */
export async function resolveDownloadFile(token) {
    const payload = verifySignedDownloadToken(token);
    const order = await OrderModel.findOne({
        _id: payload.orderId,
        buyerId: payload.buyerId,
        status: 'paid',
        downloadAccessGranted: true,
    })
        .select('items')
        .lean();
    if (!order) {
        throw new AppError('Download access revoked or order not paid', 403, {
            code: 'DOWNLOAD_ACCESS_DENIED',
        });
    }
    const filePath = resolvePrivateFilePath(payload.fileKey);
    if (!fs.existsSync(filePath)) {
        throw new AppError('Digital asset file not found in private storage', 404, {
            code: 'FILE_NOT_FOUND',
        });
    }
    const item = order.items.find((i) => i.productId.toString() === payload.productId);
    const ext = path.extname(filePath) || (item ? `.${item.fileType}` : '');
    const downloadName = item
        ? `${item.name.replace(/[^a-zA-Z0-9-_]/g, '_')}${ext}`
        : path.basename(filePath);
    return { filePath, downloadName };
}
export async function cancelPendingOrder(buyerId, orderId) {
    const order = await OrderModel.findOne({ _id: orderId, buyerId });
    if (!order) {
        throw new AppError('Order not found', 404);
    }
    if (order.status !== 'pending') {
        throw new AppError(`Cannot cancel an order with status "${order.status}"`, 400);
    }
    order.status = 'cancelled';
    await order.save();
    return order;
}
