import dotenv from 'dotenv';
dotenv.config();

import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

// Store test IDs for use across test files
export let testIds: {
  stephenKingId: string;
  pinkFloydId: string;
  darkTowerId: string;
  theWallId: string;
};

beforeAll(async () => {
  // Clean slate
  await prisma.media.deleteMany();
  await prisma.artist.deleteMany();

  // Insert controlled test data
  const stephen = await prisma.artist.create({
    data: {
      fullName: 'Stephen King',
      artistType: 'Author',
      media: {
        create: [
          { mediaName: 'The Dark Tower', mediaType: 'Book' },
          { mediaName: 'The Shining', mediaType: 'Book' },
        ],
      },
    },
    include: { media: true },
  });

  const pinkFloyd = await prisma.artist.create({
    data: {
      fullName: 'Pink Floyd',
      artistType: 'Music Group',
      media: {
        create: [
          { mediaName: 'The Wall', mediaType: 'Album' },
          { mediaName: 'The Dark Side of the Moon', mediaType: 'Album' },
        ],
      },
    },
    include: { media: true },
  });

  testIds = {
    stephenKingId: stephen.id,
    pinkFloydId: pinkFloyd.id,
    darkTowerId: stephen.media.find((m) => m.mediaName === 'The Dark Tower')!.id,
    theWallId: pinkFloyd.media.find((m) => m.mediaName === 'The Wall')!.id,
  };
});

afterAll(async () => {
  await prisma.media.deleteMany();
  await prisma.artist.deleteMany();
  await prisma.$disconnect();
  await pool.end();
});
