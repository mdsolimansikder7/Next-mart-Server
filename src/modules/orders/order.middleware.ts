import { Request } from 'express';
import { verifyOwnership } from '../auth/auth.middleware';
import { OrderModel } from './order.model';

export const verifyOrderOwnership = verifyOwnership(
  async (req: Request) => {
    const orderId = req.params.id || req.params.orderId;
    const order = await OrderModel.findById(orderId).select('buyerId').lean();
    return order ? order.buyerId.toString() : null;
  },
  { allowAdmin: true, resourceName: 'order' }
);
