import { verifyOwnership } from '../auth/auth.middleware.js';
import { OrderModel } from './order.model.js';
export const verifyOrderOwnership = verifyOwnership(async (req) => {
    const orderId = req.params.id || req.params.orderId;
    const order = await OrderModel.findById(orderId).select('buyerId').lean();
    return order ? order.buyerId.toString() : null;
}, { allowAdmin: true, resourceName: 'order' });
