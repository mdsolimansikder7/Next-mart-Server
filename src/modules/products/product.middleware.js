import { verifyOwnership } from '../auth/auth.middleware.js';
import { ProductModel } from './product.model.js';
export const verifyProductOwnership = verifyOwnership(async (req) => {
    const product = await ProductModel.findById(req.params.id).select('sellerId').lean();
    return product ? product.sellerId.toString() : null;
}, { allowAdmin: true, resourceName: 'product' });
