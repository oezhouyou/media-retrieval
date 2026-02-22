import { prisma } from '../config/database';
import { NotFoundError } from '../utils/errors';

export async function getAllArtists(artistType?: string) {
  return prisma.artist.findMany({
    where: artistType
      ? { artistType: { equals: artistType, mode: 'insensitive' } }
      : undefined,
    orderBy: { fullName: 'asc' },
    select: {
      id: true,
      fullName: true,
      artistType: true,
      createdAt: true,
      _count: { select: { media: true } },
    },
  });
}

export async function getArtistById(id: string) {
  const artist = await prisma.artist.findUnique({
    where: { id },
    include: { media: { orderBy: { mediaName: 'asc' } } },
  });

  if (!artist) throw new NotFoundError('Artist', id);
  return artist;
}

export async function getMediaByArtistId(artistId: string) {
  // First confirm the artist exists (404 vs empty array distinction)
  const artist = await prisma.artist.findUnique({
    where: { id: artistId },
    select: { id: true },
  });

  if (!artist) throw new NotFoundError('Artist', artistId);

  return prisma.media.findMany({
    where: { artistId },
    orderBy: { mediaName: 'asc' },
    include: {
      artist: { select: { id: true, fullName: true, artistType: true } },
    },
  });
}
