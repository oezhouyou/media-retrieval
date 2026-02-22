import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { importCsv } from '../services/csv.service';

const uploadSchema = z.object({
  content: z.string().min(1, 'CSV content is required'),
});

export async function uploadCsv(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { content } = uploadSchema.parse(req.body);
    const result = await importCsv(content);

    res.status(201).json({
      data: result,
      message: `Imported ${result.artists.created} artists and ${result.media.created} media items`,
    });
  } catch (err) {
    next(err);
  }
}
