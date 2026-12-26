import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';
export function getPrivateStorageRoot() {
    const root = path.resolve(process.cwd(), env.FILE_STORAGE_DIR);
    if (!fs.existsSync(root)) {
        fs.mkdirSync(root, { recursive: true });
    }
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
const ALLOWED_EXTENSIONS = new Set([
    '.zip',
    '.pdf',
    '.epub',
    '.fig',
    '.psd',
    '.ai',
    '.svg',
    '.png',
    '.jpg',
    '.jpeg',
    '.mp4',
    '.mp3',
    '.wav',
    '.json',
    '.csv',
    '.xlsx',
    '.docx',
    '.pptx',
    '.ttf',
    '.otf',
    '.woff2',
    '.rar',
    '.7z',
    '.tar',
    '.gz',
]);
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
