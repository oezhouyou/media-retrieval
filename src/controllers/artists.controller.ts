import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as artistsService from '../services/artists.service';

const listQuerySchema = z.object({
  type: z.string().trim().optional(),
});

const idParamSchema = z.object({
  id: z.string().uuid('Artist ID must be a valid UUID'),
});

export async function listArtists(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { type } = listQuerySchema.parse(req.query);
    const artists = await artistsService.getAllArtists(type);
    res.json({ data: artists, count: artists.length });
  } catch (err) {
    next(err);
  }
}

export async function getArtist(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const artist = await artistsService.getArtistById(id);
    res.json({ data: artist });
  } catch (err) {
    next(err);
  }
}

export async function listArtistMedia(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = idParamSchema.parse(req.params);
    const media = await artistsService.getMediaByArtistId(id);
    res.json({ data: media, count: media.length });
  } catch (err) {
    next(err);
  }
}
