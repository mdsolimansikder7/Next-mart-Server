import { AppError } from '../../utils/AppError.js';
import { CategoryModel } from './category.model.js';
function slugify(input) {
    return input
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
}
export async function listPublicCategories() {
    return CategoryModel.aggregate([
        { $match: { isActive: true } },
        {
            $lookup: {
                from: 'products',
                let: { categoryId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ['$category', '$$categoryId'] },
                                    { $eq: ['$status', 'approved'] },
                                ],
                            },
                        },
                    },
                    { $count: 'count' },
                ],
                as: 'productCountArr',
            },
        },
        {
            $addFields: {
                productCount: { $ifNull: [{ $arrayElemAt: ['$productCountArr.count', 0] }, 0] },
            },
        },
        { $project: { productCountArr: 0 } },
        { $sort: { name: 1 } },
    ]);
}
export async function createCategory(input) {
    const slug = input.slug || slugify(input.name);
    const existing = await CategoryModel.findOne({ $or: [{ slug }, { name: input.name }] });
    if (existing) {
        throw new AppError('A category with this name or slug already exists', 409);
    }
    return CategoryModel.create({
        ...input,
        slug,
    });
}
export async function updateCategory(id, input) {
    const updateData = { ...input };
    if (input.name && !input.slug) {
        updateData.slug = slugify(input.name);
    }
    const updated = await CategoryModel.findByIdAndUpdate(id, { $set: updateData }, { new: true, runValidators: true }).lean();
    if (!updated) {
        throw new AppError('Category not found', 404);
    }
    return updated;
}
export async function deleteCategory(id) {
    const deleted = await CategoryModel.findByIdAndDelete(id).lean();
    if (!deleted) {
        throw new AppError('Category not found', 404);
    }
    return deleted;
}
