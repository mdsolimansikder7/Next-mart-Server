import { Types } from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { CategoryModel } from '../categories/category.model.js';
import { UserModel } from '../users/user.model.js';
import { ProductModel } from './product.model.js';
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function buildFileTypeRegex(rawFileType) {
    const normalized = rawFileType.trim().toLowerCase();
    const aliasPatterns = {
        figma: 'fig|figma',
        fig: 'fig|figma',
        'ui kit': 'fig|figma|xd|sketch',
        'ui kits': 'fig|figma|xd|sketch',
        template: 'notion|html|pptx|ppt|fig|figma|zip',
        'e-book': 'pdf|epub',
        ebook: 'pdf|epub',
        illustration: 'svg|ai|psd|png|jpg|jpeg|webp',
        'source code': 'zip|ts|js|html|json',
    };
    const pattern = aliasPatterns[normalized] || escapeRegex(normalized);
    return new RegExp(pattern, 'i');
}
export async function listPublicProducts(filters) {
    const query = {
        status: 'approved', // Public API strictly returns approved products only
    };
    const andClauses = [];
    const searchTerm = (filters.search || filters.q || '').trim();
    if (searchTerm) {
        const searchRegex = new RegExp(escapeRegex(searchTerm), 'i');
        andClauses.push({
            $or: [
                { name: searchRegex },
                { description: searchRegex },
                { shortDescription: searchRegex },
                { tags: searchRegex },
            ],
        });
    }
    if (filters.category) {
        if (Types.ObjectId.isValid(filters.category)) {
            query.category = new Types.ObjectId(filters.category);
        }
        else {
            const rawCat = filters.category.trim();
            const escaped = escapeRegex(rawCat);
            const cat = await CategoryModel.findOne({
                $or: [
                    { slug: rawCat.toLowerCase() },
                    { name: { $regex: `^${escaped}$`, $options: 'i' } },
                ],
            })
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
    if (filters.creator) {
        const rawCreator = filters.creator.trim();
        if (Types.ObjectId.isValid(rawCreator)) {
            query.sellerId = new Types.ObjectId(rawCreator);
        }
        else {
            const creatorRegex = new RegExp(`^${escapeRegex(rawCreator)}$`, 'i');
            const matchingSellers = await UserModel.find({
                $or: [{ name: creatorRegex }, { 'sellerApplication.storeName': creatorRegex }],
            })
                .select('_id')
                .lean();
            if (matchingSellers.length === 0) {
                return {
                    data: [],
                    total: 0,
                    page: filters.page,
                    totalPages: 0,
                    limit: filters.limit,
                };
            }
            query.sellerId = { $in: matchingSellers.map((s) => s._id) };
        }
    }
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
        query.price = {};
        if (filters.minPrice !== undefined)
            query.price.$gte = filters.minPrice;
        if (filters.maxPrice !== undefined)
            query.price.$lte = filters.maxPrice;
    }
    if (filters.rating !== undefined) {
        query.averageRating = { $gte: filters.rating };
    }
    const rawFileType = filters.fileType || filters.type;
    if (rawFileType) {
        query.fileType = buildFileTypeRegex(rawFileType);
    }
    if (andClauses.length > 0) {
        query.$and = andClauses;
    }
    let sortOption;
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
        case 'popular':
            sortOption = { averageRating: -1, reviewCount: -1, totalSales: -1, createdAt: -1 };
            break;
        case 'recently_added':
        case 'newest':
        default:
            sortOption = { createdAt: -1 };
            break;
    }
    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
        ProductModel.find(query)
            .select('-fileKey')
            .populate('category', 'name slug icon')
            .populate('sellerId', 'name avatar sellerApplication.storeName verification.isVerifiedCreator')
            .sort(sortOption)
            .skip(skip)
            .limit(filters.limit)
            .lean(),
        ProductModel.countDocuments(query),
    ]);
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
export async function getProductById(productId, requester) {
    const filter = Types.ObjectId.isValid(productId)
        ? { _id: new Types.ObjectId(productId) }
        : { slug: String(productId).toLowerCase().trim() };
    const product = await ProductModel.findOne(filter)
        .select('-fileKey')
        .populate('category', 'name slug icon')
        .populate('sellerId', 'name avatar bio website socialLinks sellerApplication.storeName verification.isVerifiedCreator')
        .lean();
    if (!product) {
        throw new AppError('Product not found', 404);
    }
    if (product.status !== 'approved') {
        const sellerObjId = typeof product.sellerId === 'object' && '_id' in product.sellerId
            ? product.sellerId._id.toString()
            : String(product.sellerId);
        const canViewUnapproved = requester && (requester.role === 'admin' || requester.id === sellerObjId);
        if (!canViewUnapproved) {
            throw new AppError('Product not found', 404);
        }
    }
    return product;
}
