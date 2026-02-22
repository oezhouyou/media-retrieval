import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';

declare global {
  namespace Express {
    interface Request {
      id: string;
    }
  }
}

export function requestId(req: Request, res: Response, next: NextFunction): void {
  const id = (req.get('x-request-id') as string) || crypto.randomUUID();
  req.id = id;
  res.set('x-request-id', id);
  next();
}
