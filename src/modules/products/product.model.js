import mongoose, { Schema } from 'mongoose';
const updateLogSchema = new Schema({
    version: { type: String, required: true, trim: true, maxlength: 30 },
    changelog: { type: String, required: true, trim: true, maxlength: 1000 },
    editedFields: [{ type: String, trim: true }],
    updatedAt: { type: Date, default: Date.now },
}, { _id: false });
const productSchema = new Schema({
    sellerId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 160,
    },
    slug: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        maxlength: 200,
    },
    description: {
        type: String,
        required: true,
        trim: true,
        maxlength: 8000,
    },
    shortDescription: {
        type: String,
        trim: true,
        maxlength: 300,
    },
    price: {
        type: Number,
        required: true,
        min: 0.5,
        max: 100000,
    },
    category: {
        type: Schema.Types.ObjectId,
        ref: 'Category',
        required: true,
    },
    tags: {
        type: [{ type: String, trim: true, lowercase: true, maxlength: 40 }],
        default: [],
    },
    fileType: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        maxlength: 60,
    },
    fileSize: {
        type: Number,
        min: 0,
    },
    fileKey: {
        type: String,
        required: true,
        trim: true,
        select: false, // Never returned unless explicitly selected
    },
    previewImages: {
        type: [{ type: String, trim: true }],
        default: [],
    },
    demoUrl: {
        type: String,
        trim: true,
        maxlength: 500,
    },
    version: {
        type: String,
        default: '1.0.0',
        trim: true,
        maxlength: 30,
    },
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected', 'archived'],
        default: 'pending',
    },
    rejectionReason: {
        type: String,
        trim: true,
        maxlength: 1000,
    },
    isFeatured: {
        type: Boolean,
        default: false,
    },
    totalSales: {
        type: Number,
        default: 0,
        min: 0,
    },
    averageRating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5,
    },
    reviewCount: {
        type: Number,
        default: 0,
        min: 0,
    },
    updateLog: {
        type: [updateLogSchema],
        default: [],
    },
}, {
    timestamps: true,
    collection: 'products',
});
// Required compound index
productSchema.index({ status: 1, category: 1, price: 1, totalSales: -1, createdAt: -1 });
// Additional indexes for frequent filter & sort combinations
productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ status: 1, totalSales: -1, averageRating: -1 });
productSchema.index({ status: 1, price: 1, createdAt: -1 });
productSchema.index({ status: 1, fileType: 1, createdAt: -1 });
productSchema.index({ status: 1, averageRating: -1, reviewCount: -1 });
productSchema.index({ status: 1, isFeatured: -1, totalSales: -1 });
// Required text index on name, description, tags
productSchema.index({ name: 'text', description: 'text', tags: 'text' });
productSchema.index({ sellerId: 1, status: 1, createdAt: -1 });
productSchema.index({ slug: 1 }, { unique: true });
export const ProductModel = mongoose.model('Product', productSchema);
