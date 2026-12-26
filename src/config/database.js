import mongoose from 'mongoose';
import { env } from './env.js';
const globalForMongo = globalThis;
if (!globalForMongo.__nextmartMongoCache) {
    globalForMongo.__nextmartMongoCache = {
        conn: null,
        promise: null,
        listenersAttached: false,
    };
}
const cache = globalForMongo.__nextmartMongoCache;
export async function connectDatabase() {
    if (cache.conn && mongoose.connection.readyState === 1) {
        return cache.conn;
    }
    mongoose.set('strictQuery', true);
    if (!cache.listenersAttached) {
        cache.listenersAttached = true;
        mongoose.connection.on('connected', () => {
            console.log('[MongoDB] Connected successfully');
        });
        mongoose.connection.on('error', (err) => {
            console.error('[MongoDB] Connection error:', err);
        });
        mongoose.connection.on('disconnected', () => {
            console.warn('[MongoDB] Disconnected');
        });
    }
    if (!cache.promise) {
        cache.promise = mongoose
            .connect(env.MONGODB_URI, {
            autoIndex: env.NODE_ENV !== 'production',
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 10000,
        })
            .then((mongooseInstance) => mongooseInstance)
            .catch((err) => {
            cache.promise = null;
            throw err;
        });
    }
    cache.conn = await cache.promise;
    return cache.conn;
}
export async function disconnectDatabase() {
    cache.conn = null;
    cache.promise = null;
    await mongoose.disconnect();
}
