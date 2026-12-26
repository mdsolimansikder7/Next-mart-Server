import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
async function bootstrap() {
    try {
        await connectDatabase();
        const app = createApp();
        const server = app.listen(env.PORT, () => {
            console.log(`[Nextmart API] Running on port ${env.PORT} (${env.NODE_ENV})`);
        });
        const shutdown = async (signal) => {
            console.log(`[Nextmart API] Received ${signal}. Shutting down gracefully...`);
            server.close(async () => {
                await disconnectDatabase();
                process.exit(0);
            });
        };
        process.on('SIGINT', () => void shutdown('SIGINT'));
        process.on('SIGTERM', () => void shutdown('SIGTERM'));
    }
    catch (error) {
        console.error('[Nextmart API] Failed to start server:', error);
        process.exit(1);
    }
}
void bootstrap();
