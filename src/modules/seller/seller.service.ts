import crypto from 'crypto';
import { Types } from 'mongoose';
import { AppError } from '../../utils/AppError';
import { CategoryModel } from '../categories/category.model';
import { OrderModel } from '../orders/order.model';
import { ProductModel } from '../products/product.model';
import { ReviewModel } from '../reviews/review.model';
import { UserModel } from '../users/user.model';

const IMPORTANT_EDIT_FIELDS = new Set([
  'name',
  'description',
  'price',
  'category',
  'fileKey',
  'fileType',
  'previewImages',
]);

function generateUniqueSlug(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'product'}-${suffix}`;
}

export async function createSellerProduct(
  sellerId: Types.ObjectId,
  input: {
    name: string;
    description: string;
    shortDescription?: string;
    price: number;
    category: string;
    tags?: string[];
    fileType: string;
    fileSize?: number;
    fileKey: string;
    previewImages?: string[];
    demoUrl?: string;
    version?: string;
  }
) {
  const category = await CategoryModel.findOne({ _id: input.category, isActive: true }).select('_id');
  if (!category) {
    throw new AppError('Selected category does not exist or is inactive', 400);
  }

  const product = await ProductModel.create({
    sellerId,
    name: input.name,
    slug: generateUniqueSlug(input.name),
    description: input.description,
    shortDescription: input.shortDescription,
    price: input.price,
    category: category._id,
    tags: input.tags ?? [],
    fileType: input.fileType.toLowerCase(),
    fileSize: input.fileSize,
    fileKey: input.fileKey,
    previewImages: input.previewImages ?? [],
    demoUrl: input.demoUrl,
    version: input.version || '1.0.0',
    status: 'pending', // Always pending on creation; sellers cannot self-approve
    isFeatured: false,
    updateLog: [
      {
        version: input.version || '1.0.0',
        changelog: 'Initial product submission',
        editedFields: ['created'],
        updatedAt: new Date(),
      },
    ],
  });

  const safeProduct = await ProductModel.findById(product._id)
    .select('-fileKey')
    .populate('category', 'name slug')
    .lean();

  return safeProduct;
}

export async function listSellerProducts(
  sellerId: Types.ObjectId,
  pagination: { page: number; limit: number; skip: number },
  status?: string
) {
  const filter: Record<string, unknown> = { sellerId };
  if (status && ['pending', 'approved', 'rejected', 'archived'].includes(status)) {
    filter.status = status;
  }

  const [data, total] = await Promise.all([
    ProductModel.find(filter)
      .select('-fileKey')
      .populate('category', 'name slug')
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);

  return {
    data,
    total,
    page: pagination.page,
    totalPages: Math.ceil(total / pagination.limit),
    limit: pagination.limit,
  };
}

export async function getSellerProductById(sellerId: Types.ObjectId, productId: string) {
  const product = await ProductModel.findOne({ _id: productId, sellerId })
    .select('-fileKey')
    .populate('category', 'name slug')
    .lean();

  if (!product) {
    throw new AppError('Product not found', 404);
  }
  return product;
}

export async function updateSellerProduct(
  sellerId: Types.ObjectId,
  productId: string,
  input: Record<string, unknown>
) {
  const product = await ProductModel.findOne({ _id: productId, sellerId }).select('+fileKey');
  if (!product) {
    throw new AppError('Product not found', 404);
  }

  if (input.category) {
    const category = await CategoryModel.findOne({ _id: input.category, isActive: true }).select('_id');
    if (!category) {
      throw new AppError('Selected category does not exist or is inactive', 400);
    }
  }

  const editedFields: string[] = [];
  let hasImportantEdit = false;

  const allowedKeys = [
    'name',
    'description',
    'shortDescription',
    'price',
    'category',
    'tags',
    'fileType',
    'fileSize',
    'fileKey',
    'previewImages',
    'demoUrl',
    'version',
  ] as const;

  for (const key of allowedKeys) {
    if (input[key] !== undefined) {
      (product as unknown as Record<string, unknown>)[key] =
        key === 'fileType' && typeof input[key] === 'string'
          ? (input[key] as string).toLowerCase()
          : input[key];
      editedFields.push(key);
      if (IMPORTANT_EDIT_FIELDS.has(key)) {
        hasImportantEdit = true;
      }
    }
  }

  if (editedFields.length === 0) {
    throw new AppError('No valid fields provided for update', 400);
  }

  // Important edits on approved or rejected products move the product back to pending review
  let movedToPending = false;
  if (hasImportantEdit && (product.status === 'approved' || product.status === 'rejected')) {
    product.status = 'pending';
    product.rejectionReason = undefined;
    movedToPending = true;
  }

  product.updateLog.push({
    version: product.version,
    changelog:
      typeof input.changelog === 'string' && input.changelog.trim().length > 0
        ? input.changelog.trim()
        : `Updated fields: ${editedFields.join(', ')}`,
    editedFields,
    updatedAt: new Date(),
  });

  await product.save();

  const updated = await ProductModel.findById(product._id)
    .select('-fileKey')
    .populate('category', 'name slug')
    .lean();

  return { product: updated, movedToPending };
}

export async function deleteSellerProduct(sellerId: Types.ObjectId, productId: string) {
  const product = await ProductModel.findOne({ _id: productId, sellerId });
  if (!product) {
    throw new AppError('Product not found', 404);
  }

  if (product.totalSales > 0) {
    // Preserve download access for past paid buyers by archiving instead of hard deleting
    product.status = 'archived';
    await product.save();
    return { archived: true, productId: product._id };
  }

  await product.deleteOne();
  return { archived: false, productId: product._id };
}

export async function listSellerSales(
  sellerId: Types.ObjectId,
  pagination: { page: number; limit: number; skip: number }
) {
  const pipeline = [
    { $match: { status: 'paid', 'items.sellerId': sellerId } },
    { $unwind: '$items' },
    { $match: { 'items.sellerId': sellerId } },
    { $sort: { paidAt: -1 as const, createdAt: -1 as const } },
    {
      $facet: {
        data: [
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          {
            $project: {
              _id: 0,
              orderId: '$_id',
              orderNumber: 1,
              buyerEmail: 1,
              paidAt: 1,
              createdAt: 1,
              productId: '$items.productId',
              productName: '$items.name',
              price: '$items.price',
              commissionAmount: '$items.commissionAmount',
              sellerNetAmount: '$items.sellerNetAmount',
              currency: 1,
            },
          },
        ],
        totalCount: [{ $count: 'count' }],
      },
    },
  ];

  const [result] = await OrderModel.aggregate(pipeline);
  const total = result?.totalCount?.[0]?.count || 0;

  return {
    data: result?.data || [],
    total,
    page: pagination.page,
    totalPages: Math.ceil(total / pagination.limit),
    limit: pagination.limit,
  };
}

/**
 * Seller earnings from PAID orders only (10% platform commission / 90% net).
 */
export async function getSellerEarnings(sellerId: Types.ObjectId) {
  const [summary] = await OrderModel.aggregate([
    { $match: { status: 'paid', 'items.sellerId': sellerId } },
    { $unwind: '$items' },
    { $match: { 'items.sellerId': sellerId } },
    {
      $group: {
        _id: null,
        totalUnitsSold: { $sum: 1 },
        grossRevenue: { $sum: { $add: ['$items.commissionAmount', '$items.sellerNetAmount'] } },
        platformCommission: { $sum: '$items.commissionAmount' },
        netEarnings: { $sum: '$items.sellerNetAmount' },
      },
    },
  ]);

  return {
    commissionRate: 0.1,
    sellerShareRate: 0.9,
    totalUnitsSold: summary?.totalUnitsSold || 0,
    grossRevenue: Math.round((summary?.grossRevenue || 0) * 100) / 100,
    platformCommission: Math.round((summary?.platformCommission || 0) * 100) / 100,
    netEarnings: Math.round((summary?.netEarnings || 0) * 100) / 100,
  };
}

export async function listSellerProductReviews(
  sellerId: Types.ObjectId,
  pagination: { page: number; limit: number; skip: number }
) {
  const sellerProductIds = await ProductModel.find({ sellerId }).distinct('_id');
  const filter = { productId: { $in: sellerProductIds }, isRemoved: false };

  const [data, total] = await Promise.all([
    ReviewModel.find(filter)
      .populate('userId', 'name avatar')
      .populate('productId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    ReviewModel.countDocuments(filter),
  ]);

  return {
    data,
    total,
    page: pagination.page,
    totalPages: Math.ceil(total / pagination.limit),
    limit: pagination.limit,
  };
}

export async function updateSellerProfile(
  sellerId: Types.ObjectId,
  input: {
    name?: string;
    storeName?: string;
    avatar?: string;
    bio?: string;
    website?: string;
    socialLinks?: Record<string, string | undefined>;
  }
) {
  const updateFields: Record<string, unknown> = {};
  if (input.name !== undefined) updateFields.name = input.name;
  if (input.avatar !== undefined) updateFields.avatar = input.avatar;
  if (input.bio !== undefined) updateFields.bio = input.bio;
  if (input.website !== undefined) updateFields.website = input.website;
  if (input.storeName !== undefined) updateFields['sellerApplication.storeName'] = input.storeName;
  if (input.socialLinks !== undefined) updateFields.socialLinks = input.socialLinks;

  const updated = await UserModel.findByIdAndUpdate(
    sellerId,
    { $set: updateFields },
    { new: true, runValidators: true }
  )
    .select('-managedCoupons')
    .lean();

  if (!updated) {
    throw new AppError('Seller not found', 404);
  }

  return updated;
}
