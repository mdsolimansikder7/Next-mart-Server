import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
function ensureDirectorySafe(targetPath) {
    try {
        if (!fs.existsSync(targetPath)) {
            fs.mkdirSync(targetPath, { recursive: true });
        }
    }
    catch {
        // Ignore mkdir errors on read-only serverless roots
    }
}
export function getPrivateStorageRoot() {
    const root = isServerless
        ? path.join(os.tmpdir(), 'nextmart-private-files')
        : path.resolve(process.cwd(), env.FILE_STORAGE_DIR);
    ensureDirectorySafe(root);
    return root;
}
export function getPublicPreviewStorageRoot() {
    const root = isServerless
        ? path.join(os.tmpdir(), 'nextmart-public-previews')
        : path.resolve(process.cwd(), './storage/public-previews');
    ensureDirectorySafe(root);
    return root;
}
export function resolvePrivateFilePath(fileKey) {
    const root = getPrivateStorageRoot();
    const normalizedKey = path.normalize(fileKey).replace(/^(\.\.(\/|\\|$))+/, '');
    const resolved = path.resolve(root, normalizedKey);
    if (!resolved.startsWith(root)) {
        throw new AppError('Invalid file key', 400, { code: 'INVALID_FILE_KEY' });
    }
    return resolved;
}
const ALLOWED_EXTENSIONS = new Set([
    '.zip',
    '.pdf',
    '.epub',
    '.fig',
    '.figma',
    '.psd',
    '.ai',
    '.svg',
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.mp4',
    '.mp3',
    '.wav',
    '.json',
    '.csv',
    '.xlsx',
    '.docx',
    '.pptx',
    '.ppt',
    '.html',
    '.js',
    '.ts',
    '.ttf',
    '.otf',
    '.woff2',
    '.rar',
    '.7z',
    '.tar',
    '.gz',
]);
const ALLOWED_PREVIEW_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const PREVIEW_FIELD_NAMES = new Set(['thumbnail', 'previewImage', 'previewImages']);
const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, getPrivateStorageRoot());
    },
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const safeName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
        cb(null, safeName);
    },
});
const productAssetsStorage = multer.diskStorage({
    destination: (_req, file, cb) => {
        if (PREVIEW_FIELD_NAMES.has(file.fieldname)) {
            cb(null, getPublicPreviewStorageRoot());
            return;
        }
        cb(null, getPrivateStorageRoot());
    },
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const safeName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
        cb(null, safeName);
    },
});
export const privateFileUpload = multer({
    storage,
    limits: {
        fileSize: 100 * 1024 * 1024, // 100 MB
    },
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext)) {
            cb(new AppError(`Unsupported file extension: ${ext || 'unknown'}`, 400));
            return;
        }
        cb(null, true);
    },
});
const productAssetsMulter = multer({
    storage: productAssetsStorage,
    limits: {
        fileSize: 100 * 1024 * 1024, // 100 MB
        files: 15,
    },
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (PREVIEW_FIELD_NAMES.has(file.fieldname)) {
            if (!ALLOWED_PREVIEW_IMAGE_EXTENSIONS.has(ext)) {
                cb(new AppError(`Unsupported preview image extension: ${ext || 'unknown'}`, 400));
                return;
            }
            cb(null, true);
            return;
        }
        if (!ALLOWED_EXTENSIONS.has(ext)) {
            cb(new AppError(`Unsupported file extension: ${ext || 'unknown'}`, 400));
            return;
        }
        cb(null, true);
    },
}).fields([
    { name: 'files', maxCount: 10 },
    { name: 'file', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
    { name: 'previewImage', maxCount: 1 },
    { name: 'previewImages', maxCount: 10 },
]);
export function maybeUploadProductAssets(req, res, next) {
    if (req.is('multipart/form-data')) {
        productAssetsMulter(req, res, next);
        return;
    }
    next();
}
