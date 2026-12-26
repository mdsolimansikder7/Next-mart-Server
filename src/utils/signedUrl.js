import crypto from 'crypto';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';
function getSigningSecret() {
    return crypto
        .createHash('sha256')
        .update(`${env.AUTH_SECRET}:nextmart-download-signing`)
        .digest('hex');
}
export function createSignedDownloadToken(payload, ttlSeconds = env.SIGNED_URL_TTL_SECONDS) {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const fullPayload = { ...payload, exp };
    const encodedPayload = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
    const signature = crypto
        .createHmac('sha256', getSigningSecret())
        .update(encodedPayload)
        .digest('base64url');
    return {
        token: `${encodedPayload}.${signature}`,
        expiresAt: new Date(exp * 1000).toISOString(),
    };
}
export function verifySignedDownloadToken(token) {
    const parts = token.split('.');
    if (parts.length !== 2) {
        throw new AppError('Invalid download token', 401, { code: 'INVALID_DOWNLOAD_TOKEN' });
    }
    const [encodedPayload, signature] = parts;
    const expectedSignature = crypto
        .createHmac('sha256', getSigningSecret())
        .update(encodedPayload)
        .digest('base64url');
    const sigBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);
    if (sigBuffer.length !== expectedBuffer.length ||
        !crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
        throw new AppError('Invalid download token signature', 401, { code: 'INVALID_DOWNLOAD_TOKEN' });
    }
    let parsed;
    try {
        parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    }
    catch {
        throw new AppError('Malformed download token payload', 401, { code: 'INVALID_DOWNLOAD_TOKEN' });
    }
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
        throw new AppError('Download link has expired. Please generate a new download link.', 401, {
            code: 'DOWNLOAD_TOKEN_EXPIRED',
        });
    }
    return parsed;
}
