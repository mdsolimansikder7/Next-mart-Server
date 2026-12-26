import crypto from 'crypto';
import { AppError } from '../../utils/AppError.js';
import { CategoryModel } from '../categories/category.model.js';
import { OrderModel } from '../orders/order.model.js';
import { ProductModel } from '../products/product.model.js';
import { ReviewModel } from '../reviews/review.model.js';
import { UserModel } from '../users/user.model.js';
const IMPORTANT_EDIT_FIELDS = new Set([
    'name',
    'description',
    'price',
    'category',
    'fileKey',
    'fileType',
    'previewImages',
]);
function generateUniqueSlug(name) {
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
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function slugifyCategory(value) {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
}
async function resolveActiveCategory(categoryInput) {
    const trimmed = typeof categoryInput === 'string' ? categoryInput.trim() : '';
    if (!trimmed) {
        throw new AppError('Category is required', 400);
    }
    if (OBJECT_ID_REGEX.test(trimmed)) {
        const byId = await CategoryModel.findOne({ _id: trimmed, isActive: true }).select('_id');
        if (!byId) {
            throw new AppError('Selected category does not exist or is inactive', 400);
        }
        return byId;
    }
    const slug = slugifyCategory(trimmed);
    const compactSlug = slug.replace(/-/g, '');
    const existing = await CategoryModel.findOne({
        isActive: true,
        $or: [
            { slug },
            { slug: compactSlug },
            { name: { $regex: new RegExp(`^${escapeRegex(trimmed)}$`, 'i') } },
        ],
    }).select('_id');
    if (existing) {
        return existing;
    }
    // Auto-create standard frontend category if not seeded yet
    const created = await CategoryModel.findOneAndUpdate({ slug }, {
        $setOnInsert: {
            name: trimmed,
            slug,
            isActive: true,
        },
    }, { upsert: true, new: true }).select('_id');
    return created;
}
export async function createSellerProduct(sellerId, input) {
    const category = await resolveActiveCategory(input.category);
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
export async function listSellerProducts(sellerId, pagination, status, search) {
    const filter = { sellerId };
    if (status && ['pending', 'approved', 'rejected', 'archived'].includes(status)) {
        filter.status = status;
    }
    if (search?.trim()) {
        const regex = new RegExp(escapeRegex(search.trim()), 'i');
        filter.$or = [{ name: regex }, { description: regex }, { tags: regex }];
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
export async function getSellerProductById(sellerId, productId) {
    const product = await ProductModel.findOne({ _id: productId, sellerId })
        .select('-fileKey')
        .populate('category', 'name slug')
        .lean();
    if (!product) {
        throw new AppError('Product not found', 404);
    }
    return product;
}
export async function updateSellerProduct(sellerId, productId, input) {
    const product = await ProductModel.findOne({ _id: productId, sellerId }).select('+fileKey');
    if (!product) {
        throw new AppError('Product not found', 404);
    }
    let resolvedCategoryId;
    if (input.category) {
        const category = await resolveActiveCategory(input.category);
        resolvedCategoryId = category._id;
    }
    const editedFields = [];
    let hasImportantEdit = false;
    if (input.status === 'archived') {
        product.status = 'archived';
        editedFields.push('status');
    }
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
    ];
    for (const key of allowedKeys) {
        if (input[key] !== undefined) {
            product[key] =
                key === 'category' && resolvedCategoryId
                    ? resolvedCategoryId
                    : key === 'fileType' && typeof input[key] === 'string'
                        ? input[key].toLowerCase()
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
    if (input.status !== 'archived' && hasImportantEdit && (product.status === 'approved' || product.status === 'rejected')) {
        product.status = 'pending';
        product.rejectionReason = undefined;
        movedToPending = true;
    }
    const changelogText = typeof input.changelog === 'string' && input.changelog.trim().length > 0
        ? input.changelog.trim()
        : typeof input.reason === 'string' && input.reason.trim().length > 0
            ? input.reason.trim()
            : `Updated fields: ${editedFields.join(', ')}`;
    product.updateLog.push({
        version: product.version,
        changelog: changelogText,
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
export async function deleteSellerProduct(sellerId, productId) {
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
export async function listSellerSales(sellerId, pagination, filters = {}) {
    const matchOrder = { status: 'paid', 'items.sellerId': sellerId };
    if (filters.status && filters.status !== 'paid') {
        return {
            data: [],
            total: 0,
            page: pagination.page,
            totalPages: 0,
            limit: pagination.limit,
        };
    }
    const itemMatch = { 'items.sellerId': sellerId };
    if (filters.search?.trim()) {
        const regex = new RegExp(escapeRegex(filters.search.trim()), 'i');
        itemMatch.$or = [{ orderNumber: regex }, { 'items.name': regex }, { buyerEmail: regex }];
    }
    const pipeline = [
        { $match: matchOrder },
        { $unwind: '$items' },
        { $match: itemMatch },
        { $sort: { paidAt: -1, createdAt: -1 } },
        {
            $facet: {
                data: [
                    { $skip: pagination.skip },
                    { $limit: pagination.limit },
                    {
                        $project: {
                            _id: 0,
                            id: {
                                $concat: [
                                    { $toString: '$_id' },
                                    '-',
                                    { $toString: '$items.productId' },
                                ],
                            },
                            orderId: '$_id',
                            orderNumber: 1,
                            buyerEmail: 1,
                            status: '$status',
                            paidAt: 1,
                            createdAt: { $ifNull: ['$paidAt', '$createdAt'] },
                            productId: '$items.productId',
                            productName: '$items.name',
                            price: '$items.price',
                            grossAmount: {
                                $round: [
                                    { $add: ['$items.commissionAmount', '$items.sellerNetAmount'] },
                                    2,
                                ],
                            },
                            commissionAmount: '$items.commissionAmount',
                            sellerNetAmount: '$items.sellerNetAmount',
                            netAmount: '$items.sellerNetAmount',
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
 * Seller earnings from PAID orders only (10% platform commission / 90% net),
 * including monthly payout statement rows for the Earnings table.
 */
export async function getSellerEarnings(sellerId, filters = {}) {
    if (filters.status && filters.status !== 'paid') {
        return {
            commissionRate: 0.1,
            sellerShareRate: 0.9,
            totalUnitsSold: 0,
            grossRevenue: 0,
            platformCommission: 0,
            netEarnings: 0,
            monthlyBreakdown: [],
        };
    }
    const [summaryResult, monthlyRows] = await Promise.all([
        OrderModel.aggregate([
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
        ]),
        OrderModel.aggregate([
            { $match: { status: 'paid', 'items.sellerId': sellerId } },
            { $unwind: '$items' },
            { $match: { 'items.sellerId': sellerId } },
            {
                $group: {
                    _id: {
                        year: { $year: { $ifNull: ['$paidAt', '$createdAt'] } },
                        month: { $month: { $ifNull: ['$paidAt', '$createdAt'] } },
                    },
                    unitsSold: { $sum: 1 },
                    grossAmount: { $sum: { $add: ['$items.commissionAmount', '$items.sellerNetAmount'] } },
                    commissionAmount: { $sum: '$items.commissionAmount' },
                    netAmount: { $sum: '$items.sellerNetAmount' },
                },
            },
            { $sort: { '_id.year': -1, '_id.month': -1 } },
        ]),
    ]);
    const summary = summaryResult[0];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let monthlyBreakdown = monthlyRows.map((row) => {
        const year = row._id.year;
        const monthIdx = Math.max(0, Math.min(11, (row._id.month || 1) - 1));
        const periodKey = `${year}-${String(row._id.month).padStart(2, '0')}`;
        const periodLabel = `${monthNames[monthIdx]} ${year}`;
        return {
            id: periodKey,
            period: periodLabel,
            unitsSold: row.unitsSold,
            grossAmount: Math.round(row.grossAmount * 100) / 100,
            commissionAmount: Math.round(row.commissionAmount * 100) / 100,
            netAmount: Math.round(row.netAmount * 100) / 100,
            status: 'paid',
        };
    });
    if (filters.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        monthlyBreakdown = monthlyBreakdown.filter((row) => row.period.toLowerCase().includes(q) || row.id.includes(q));
    }
    return {
        commissionRate: 0.1,
        sellerShareRate: 0.9,
        totalUnitsSold: summary?.totalUnitsSold || 0,
        grossRevenue: Math.round((summary?.grossRevenue || 0) * 100) / 100,
        platformCommission: Math.round((summary?.platformCommission || 0) * 100) / 100,
        netEarnings: Math.round((summary?.netEarnings || 0) * 100) / 100,
        monthlyBreakdown,
    };
}
export async function listSellerProductReviews(sellerId, pagination) {
    const sellerProductIds = await ProductModel.find({ sellerId }).distinct('_id');
    const filter = { productId: { $in: sellerProductIds }, isRemoved: false };
    const [rawData, total] = await Promise.all([
        ReviewModel.find(filter)
            .populate('userId', 'name avatar')
            .populate('productId', 'name slug')
            .sort({ createdAt: -1 })
            .skip(pagination.skip)
            .limit(pagination.limit)
            .lean(),
        ReviewModel.countDocuments(filter),
    ]);
    const data = rawData.map((rev) => ({
        ...rev,
        id: rev._id.toString(),
        productName: typeof rev.productId === 'object' && rev.productId?.name ? rev.productId.name : '',
        buyerName: typeof rev.userId === 'object' && rev.userId?.name ? rev.userId.name : '',
    }));
    return {
        data,
        total,
        page: pagination.page,
        totalPages: Math.ceil(total / pagination.limit),
        limit: pagination.limit,
    };
}
export async function updateSellerProfile(sellerId, input) {
    const updateFields = {};
    if (input.name !== undefined)
        updateFields.name = input.name;
    if (input.avatar !== undefined)
        updateFields.avatar = input.avatar;
    if (input.phone !== undefined)
        updateFields.phone = input.phone;
    if (input.bio !== undefined)
        updateFields.bio = input.bio;
    if (input.website !== undefined)
        updateFields.website = input.website;
    if (input.storeName !== undefined)
        updateFields['sellerApplication.storeName'] = input.storeName;
    if (input.socialLinks !== undefined)
        updateFields.socialLinks = input.socialLinks;
    const updated = await UserModel.findByIdAndUpdate(sellerId, { $set: updateFields }, { new: true, runValidators: true })
        .select('-managedCoupons')
        .lean();
    if (!updated) {
        throw new AppError('Seller not found', 404);
    }
    return updated;
}
