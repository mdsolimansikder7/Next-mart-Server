import { Types } from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { ProductModel } from '../products/product.model.js';
import { UserModel } from './user.model.js';
export async function getUserProfile(userId) {
    const user = await UserModel.findById(userId).select('-managedCoupons').lean();
    if (!user) {
        throw new AppError('User not found', 404);
    }
    return user;
}
/**
 * Updates strictly whitelisted profile fields.
 * Users can NEVER change their own role, status, verification, or sellerApplication.
 */
export async function updateUserProfile(userId, input) {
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
    if (input.socialLinks !== undefined) {
        updateFields.socialLinks = {
            ...(input.socialLinks.twitter !== undefined ? { twitter: input.socialLinks.twitter } : {}),
            ...(input.socialLinks.github !== undefined ? { github: input.socialLinks.github } : {}),
            ...(input.socialLinks.dribbble !== undefined ? { dribbble: input.socialLinks.dribbble } : {}),
            ...(input.socialLinks.portfolio !== undefined ? { portfolio: input.socialLinks.portfolio } : {}),
        };
    }
    const updated = await UserModel.findByIdAndUpdate(userId, { $set: updateFields }, { new: true, runValidators: true })
        .select('-managedCoupons')
        .lean();
    if (!updated) {
        throw new AppError('User not found', 404);
    }
    return updated;
}
export async function getUserWishlist(userId) {
    const user = await UserModel.findById(userId)
        .select('wishlist')
        .populate({
        path: 'wishlist',
        match: { status: 'approved' },
        select: '-fileKey',
        populate: [
            { path: 'category', select: 'name slug' },
            { path: 'sellerId', select: 'name avatar sellerApplication.storeName' },
        ],
    })
        .lean();
    if (!user) {
        throw new AppError('User not found', 404);
    }
    return user.wishlist || [];
}
export async function addToWishlist(userId, productId) {
    const product = await ProductModel.findOne({ _id: productId, status: 'approved' }).select('_id');
    if (!product) {
        throw new AppError('Approved product not found', 404);
    }
    await UserModel.findByIdAndUpdate(userId, {
        $addToSet: { wishlist: product._id },
    });
    return getUserWishlist(userId);
}
export async function removeFromWishlist(userId, productId) {
    await UserModel.findByIdAndUpdate(userId, {
        $pull: { wishlist: new Types.ObjectId(productId) },
    });
    return getUserWishlist(userId);
}
export async function submitSellerApplication(userId, input) {
    const user = await UserModel.findById(userId);
    if (!user) {
        throw new AppError('User not found', 404);
    }
    if (user.role === 'seller') {
        throw new AppError('You are already an approved seller', 400, { code: 'ALREADY_SELLER' });
    }
    if (user.role === 'admin') {
        throw new AppError('Admin accounts cannot submit a seller application', 400);
    }
    if (user.sellerApplication.status === 'pending') {
        throw new AppError('Your seller application is already under review', 409, {
            code: 'APPLICATION_PENDING',
        });
    }
    user.sellerApplication = {
        status: 'pending',
        storeName: input.storeName,
        bio: input.bio,
        portfolioUrl: input.portfolioUrl,
        skills: input.skills ?? [],
        appliedAt: new Date(),
        reviewedAt: undefined,
        reviewedBy: undefined,
        rejectionReason: undefined,
    };
    await user.save();
    return user.sellerApplication;
}
export async function getSellerApplicationStatus(userId) {
    const user = await UserModel.findById(userId).select('role sellerApplication').lean();
    if (!user) {
        throw new AppError('User not found', 404);
    }
    return {
        role: user.role,
        application: user.sellerApplication,
    };
}
/**
 * Public API: GET /api/creators/featured
 * Aggregates active sellers ranked by total sales and average product rating.
 */
export async function getFeaturedCreators(limit = 6) {
    const safeLimit = Math.min(Math.max(limit, 1), 24);
    return UserModel.aggregate([
        { $match: { role: 'seller', status: 'active' } },
        {
            $lookup: {
                from: 'products',
                let: { sellerId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ['$sellerId', '$$sellerId'] },
                                    { $eq: ['$status', 'approved'] },
                                ],
                            },
                        },
                    },
                    {
                        $group: {
                            _id: null,
                            productCount: { $sum: 1 },
                            totalSales: { $sum: '$totalSales' },
                            avgRating: { $avg: '$averageRating' },
                        },
                    },
                ],
                as: 'productStats',
            },
        },
        {
            $addFields: {
                stats: { $arrayElemAt: ['$productStats', 0] },
            },
        },
        {
            $project: {
                _id: 1,
                name: 1,
                avatar: 1,
                bio: 1,
                website: 1,
                socialLinks: 1,
                storeName: '$sellerApplication.storeName',
                isVerifiedCreator: '$verification.isVerifiedCreator',
                productCount: { $ifNull: ['$stats.productCount', 0] },
                totalSales: { $ifNull: ['$stats.totalSales', 0] },
                averageRating: {
                    $round: [{ $ifNull: ['$stats.avgRating', 0] }, 2],
                },
                createdAt: 1,
            },
        },
        { $sort: { totalSales: -1, averageRating: -1, productCount: -1 } },
        { $limit: safeLimit },
    ]);
}
