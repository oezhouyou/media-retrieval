import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'csv-parse/sync';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { logger } from '../utils/logger';

import dotenv from 'dotenv';
dotenv.config();

// Use a standalone Prisma client for seeding (not the singleton)
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

interface CsvRow {
  full_name: string;
  artist_type: string;
  media_name: string;
  media_type: string;
}

interface DataQualityIssue {
  row: number;
  field: string;
  original: string;
  normalized: string;
  issue: string;
}

function normalize(value: string): string {
  return value.trim();
}

function normalizeForDedup(value: string): string {
  return value.trim().toLowerCase();
}

async function seed() {
  const csvPath = path.resolve(process.cwd(), process.env.CSV_PATH ?? './reference/media.csv');
  logger.info({ csvPath }, 'Starting CSV seed');

  if (!fs.existsSync(csvPath)) {
    logger.error({ csvPath }, 'CSV file not found');
    process.exit(1);
  }

  const raw = fs.readFileSync(csvPath, 'utf-8');

  const rows: CsvRow[] = parse(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: false, // Manual trimming so we can log what was cleaned
  });

  logger.info({ rowCount: rows.length }, 'CSV parsed');

  const issues: DataQualityIssue[] = [];

  // --- Pass 1: Normalize and detect issues ---
  const normalizedRows = rows.map((row, index) => {
    const csvRow = index + 2; // +1 for 0-index, +1 for header row
    const fullName = normalize(row.full_name);
    const mediaName = normalize(row.media_name);
    const artistType = normalize(row.artist_type);
    const mediaType = normalize(row.media_type);

    if (fullName !== row.full_name) {
      issues.push({
        row: csvRow,
        field: 'full_name',
        original: JSON.stringify(row.full_name),
        normalized: JSON.stringify(fullName),
        issue: 'Whitespace trimmed',
      });
    }

    if (mediaName !== row.media_name) {
      issues.push({
        row: csvRow,
        field: 'media_name',
        original: JSON.stringify(row.media_name),
        normalized: JSON.stringify(mediaName),
        issue: 'Whitespace trimmed',
      });
    }

    return { fullName, artistType, mediaName, mediaType, csvRow };
  });

  // --- Pass 2: Detect duplicates (exact and case-inconsistent) ---
  const mediaSeen = new Map<string, { mediaName: string; row: number }>();

  for (const row of normalizedRows) {
    const key = [
      normalizeForDedup(row.fullName),
      normalizeForDedup(row.artistType),
      normalizeForDedup(row.mediaName),
    ].join('|');

    const existing = mediaSeen.get(key);
    if (existing) {
      if (existing.mediaName !== row.mediaName) {
        issues.push({
          row: row.csvRow,
          field: 'media_name',
          original: row.mediaName,
          normalized: existing.mediaName,
          issue: `Case-inconsistent duplicate of row ${existing.row} — using first occurrence`,
        });
      } else {
        issues.push({
          row: row.csvRow,
          field: 'media_name',
          original: row.mediaName,
          normalized: row.mediaName,
          issue: `Exact duplicate of row ${existing.row} — will be skipped`,
        });
      }
    } else {
      mediaSeen.set(key, { mediaName: row.mediaName, row: row.csvRow });
    }
  }

  // Log all data quality issues
  if (issues.length > 0) {
    logger.warn({ issueCount: issues.length }, 'Data quality issues detected');
    for (const issue of issues) {
      logger.warn(issue, 'Data quality issue');
    }
  } else {
    logger.info('No data quality issues found');
  }

  // --- Pass 3: Upsert artists ---
  const artistIdMap = new Map<string, string>();
  let artistsCreated = 0;

  for (const row of normalizedRows) {
    const artistKey = `${row.fullName}|${row.artistType}`;
    if (artistIdMap.has(artistKey)) continue; // Already processed

    const artist = await prisma.artist.upsert({
      where: {
        fullName_artistType: {
          fullName: row.fullName,
          artistType: row.artistType,
        },
      },
      update: {},
      create: {
        fullName: row.fullName,
        artistType: row.artistType,
      },
    });

    artistIdMap.set(artistKey, artist.id);
    artistsCreated++;
  }

  logger.info({ artistsCreated }, 'Artists upserted');

  // --- Pass 4: Upsert media (first-occurrence casing wins) ---
  let mediaCreated = 0;
  let mediaSkipped = 0;
  const processedMedia = new Set<string>();

  for (const row of normalizedRows) {
    const dedupKey = [
      normalizeForDedup(row.fullName),
      normalizeForDedup(row.artistType),
      normalizeForDedup(row.mediaName),
    ].join('|');

    if (processedMedia.has(dedupKey)) {
      mediaSkipped++;
      continue;
    }
    processedMedia.add(dedupKey);

    const artistKey = `${row.fullName}|${row.artistType}`;
    const artistId = artistIdMap.get(artistKey);

    if (!artistId) {
      logger.error({ row }, 'Could not resolve artist ID — skipping');
      continue;
    }

    // Use the first-occurrence casing (already in mediaSeen map)
    const canonical = mediaSeen.get(dedupKey);
    const mediaName = canonical ? canonical.mediaName : row.mediaName;

    await prisma.media.upsert({
      where: {
        mediaName_artistId: {
          mediaName,
          artistId,
        },
      },
      update: {},
      create: {
        mediaName,
        mediaType: row.mediaType,
        artistId,
      },
    });

    mediaCreated++;
  }

  logger.info({ mediaCreated, mediaSkipped }, 'Media upserted');
  logger.info('Seed complete');
}

seed()
  .catch((err) => {
    logger.error({ err }, 'Seed failed');
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
