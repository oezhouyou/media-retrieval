import { prisma } from '../config/database';
import { NotFoundError } from '../utils/errors';

export async function getMediaById(id: string) {
  const item = await prisma.media.findUnique({
    where: { id },
    include: {
      artist: {
        select: { id: true, fullName: true, artistType: true },
      },
    },
  });

  if (!item) throw new NotFoundError('Media', id);
  return item;
}
