import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as mediaService from '../services/media.service';

const idParamSchema = z.object({
  id: z.string().uuid('Media ID must be a valid UUID'),
});

export async function getMedia(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const item = await mediaService.getMediaById(id);
    res.json({ data: item });
  } catch (err) {
    next(err);
  }
}
