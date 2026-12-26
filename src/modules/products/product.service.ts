import { FilterQuery, SortOrder, Types } from 'mongoose';
import { AuthenticatedUser } from '../../types/common';
import { AppError } from '../../utils/AppError';
import { CategoryModel } from '../categories/category.model';
import { IProduct, ProductModel } from './product.model';

export interface PublicProductFilters {
  search?: string;
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  rating?: number;
  fileType?: string;
  sort?: 'price_asc' | 'price_desc' | 'newest' | 'best_selling';
  page: number;
  limit: number;
}

export async function listPublicProducts(filters: PublicProductFilters) {
  const query: FilterQuery<IProduct> = {
    status: 'approved', // Public API strictly returns approved products only
  };

  const searchTerm = (filters.search || filters.q || '').trim();
  if (searchTerm) {
    // Uses text index on name, description, tags
    query.$text = { $search: searchTerm };
  }

  if (filters.category) {
    if (Types.ObjectId.isValid(filters.category)) {
      query.category = new Types.ObjectId(filters.category);
    } else {
      const cat = await CategoryModel.findOne({ slug: filters.category.toLowerCase() })
        .select('_id')
        .lean();
      if (!cat) {
        return {
          data: [],
          total: 0,
          page: filters.page,
          totalPages: 0,
          limit: filters.limit,
        };
      }
      query.category = cat._id;
    }
  }

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    query.price = {};
    if (filters.minPrice !== undefined) query.price.$gte = filters.minPrice;
    if (filters.maxPrice !== undefined) query.price.$lte = filters.maxPrice;
  }

  if (filters.rating !== undefined) {
    query.averageRating = { $gte: filters.rating };
  }

  if (filters.fileType) {
    query.fileType = filters.fileType.toLowerCase().trim();
  }

  let sortOption: Record<string, SortOrder | { $meta: 'textScore' }>;
  switch (filters.sort) {
    case 'price_asc':
      sortOption = { price: 1, createdAt: -1 };
      break;
    case 'price_desc':
      sortOption = { price: -1, createdAt: -1 };
      break;
    case 'best_selling':
      sortOption = { totalSales: -1, averageRating: -1, createdAt: -1 };
      break;
    case 'newest':
    default:
      sortOption = searchTerm
        ? { score: { $meta: 'textScore' }, createdAt: -1 }
        : { createdAt: -1 };
      break;
  }

  const skip = (filters.page - 1) * filters.limit;

  const findQuery = ProductModel.find(query)
    .select('-fileKey')
    .populate('category', 'name slug icon')
    .populate('sellerId', 'name avatar sellerApplication.storeName verification.isVerifiedCreator')
    .sort(sortOption)
    .skip(skip)
    .limit(filters.limit);

  if (searchTerm) {
    findQuery.select({ score: { $meta: 'textScore' } });
  }

  const [data, total] = await Promise.all([findQuery.lean(), ProductModel.countDocuments(query)]);

  return {
    data,
    total,
    page: filters.page,
    totalPages: Math.ceil(total / filters.limit),
    limit: filters.limit,
  };
}

export async function getFeaturedProducts() {
  return ProductModel.find({ status: 'approved' })
    .select('-fileKey')
    .populate('category', 'name slug icon')
    .populate('sellerId', 'name avatar sellerApplication.storeName verification.isVerifiedCreator')
    .sort({ isFeatured: -1, averageRating: -1, totalSales: -1, createdAt: -1 })
    .limit(6)
    .lean();
}

export async function getTrendingProducts(limit = 8) {
  const safeLimit = Math.min(Math.max(limit, 1), 24);
  return ProductModel.find({ status: 'approved' })
    .select('-fileKey')
    .populate('category', 'name slug icon')
    .populate('sellerId', 'name avatar sellerApplication.storeName verification.isVerifiedCreator')
    .sort({ totalSales: -1, averageRating: -1, createdAt: -1 })
    .limit(safeLimit)
    .lean();
}

export async function getProductById(productId: string, requester?: AuthenticatedUser) {
  const product = await ProductModel.findById(productId)
    .select('-fileKey')
    .populate('category', 'name slug icon')
    .populate('sellerId', 'name avatar bio website socialLinks sellerApplication.storeName verification.isVerifiedCreator')
    .lean();

  if (!product) {
    throw new AppError('Product not found', 404);
  }

  if (product.status !== 'approved') {
    const sellerObjId =
      typeof product.sellerId === 'object' && '_id' in product.sellerId
        ? product.sellerId._id.toString()
        : String(product.sellerId);

    const canViewUnapproved =
      requester && (requester.role === 'admin' || requester.id === sellerObjId);

    if (!canViewUnapproved) {
      throw new AppError('Product not found', 404);
    }
  }

  return product;
}
