import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const details = {
      requestId: req.id,
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      contentLength: res.get('content-length'),
      duration: `${duration}ms`,
    };

    if (res.statusCode >= 500) {
      logger.error(details, 'HTTP request');
    } else if (res.statusCode >= 400) {
      logger.warn(details, 'HTTP request');
    } else {
      logger.info(details, 'HTTP request');
    }
  });

  next();
}
