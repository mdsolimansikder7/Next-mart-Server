import { Request } from 'express';
import { verifyOwnership } from '../auth/auth.middleware';
import { ProductModel } from './product.model';

export const verifyProductOwnership = verifyOwnership(
  async (req: Request) => {
    const product = await ProductModel.findById(req.params.id).select('sellerId').lean();
    return product ? product.sellerId.toString() : null;
  },
  { allowAdmin: true, resourceName: 'product' }
);
