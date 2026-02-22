import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { CsvError } from 'csv-parse/sync';
import { Prisma } from '../generated/prisma/client';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Body-parser SyntaxError (malformed JSON)
  if (err instanceof SyntaxError && 'statusCode' in err) {
    const statusCode = (err as SyntaxError & { statusCode: number }).statusCode;
    res.status(statusCode).json({ error: 'Bad Request', message: err.message });
    return;
  }

  // Zod validation errors
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation Error',
      details: err.flatten().fieldErrors,
    });
    return;
  }

  // CSV parsing errors (malformed CSV input)
  if (err instanceof CsvError) {
    res.status(400).json({
      error: 'CSV Parse Error',
      message: err.message,
    });
    return;
  }

  // Prisma unique constraint violation
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    res.status(409).json({ error: 'Conflict', message: 'Resource already exists' });
    return;
  }

  // Prisma record not found
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
    res.status(404).json({ error: 'Not Found', message: 'Resource not found' });
    return;
  }

  // Our operational errors
  if (err instanceof AppError && err.isOperational) {
    res.status(err.statusCode).json({ error: err.name, message: err.message });
    return;
  }

  // Unknown errors — log full details, never leak internals to clients
  logger.error({ err }, 'Unhandled error');
  const message = process.env.NODE_ENV === 'production'
    ? 'An unexpected error occurred'
    : (err instanceof Error ? err.message : String(err));

  res.status(500).json({
    error: 'Internal Server Error',
    message,
  });
}
