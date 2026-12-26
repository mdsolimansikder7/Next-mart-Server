import mongoose from 'mongoose';
import { env } from './env.js';
export async function connectDatabase() {
    mongoose.set('strictQuery', true);
    mongoose.connection.on('connected', () => {
        console.log('[MongoDB] Connected successfully');
    });
    mongoose.connection.on('error', (err) => {
        console.error('[MongoDB] Connection error:', err);
    });
    mongoose.connection.on('disconnected', () => {
        console.warn('[MongoDB] Disconnected');
    });
    await mongoose.connect(env.MONGODB_URI, {
        autoIndex: env.NODE_ENV !== 'production',
    });
}
export async function disconnectDatabase() {
    await mongoose.disconnect();
}
