import { config } from './config/index';
import { createApp } from './app';
import { logger } from './utils/logger';
import { prisma } from './config/database';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function main() {
  // Validate database connectivity before accepting traffic
  try {
    await prisma.$queryRaw`SELECT 1`;
    logger.info('Database connection verified');
  } catch (err) {
    logger.error({ err }, 'Database connection failed on startup');
    process.exit(1);
  }

  const app = createApp();

  const server = app.listen(config.PORT, () => {
    logger.info(
      { port: config.PORT, env: config.NODE_ENV },
      'Media catalog API server started',
    );
  });

  // Graceful shutdown with forced timeout
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutdown signal received');

    // Force exit if graceful shutdown takes too long
    const forceTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceTimer.unref();

    server.close(async () => {
      await prisma.$disconnect();
      logger.info('Server closed, database disconnected');
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});
