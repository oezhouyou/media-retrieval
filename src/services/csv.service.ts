import { parse } from 'csv-parse/sync';
import { prisma } from '../config/database';
import { logger } from '../utils/logger';

interface CsvRow {
  full_name: string;
  artist_type: string;
  media_name: string;
  media_type: string;
}

export interface DataQualityIssue {
  row: number;
  field: string;
  original: string;
  normalized: string;
  issue: string;
}

export interface ImportResult {
  artists: { created: number; skipped: number };
  media: { created: number; skipped: number };
  issues: DataQualityIssue[];
}

function normalize(value: string): string {
  return value.trim();
}

function normalizeForDedup(value: string): string {
  return value.trim().toLowerCase();
}

export async function importCsv(csvText: string): Promise<ImportResult> {
  const rows: CsvRow[] = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: false,
  });

  logger.info({ rowCount: rows.length }, 'CSV parsed for import');

  const issues: DataQualityIssue[] = [];

  // --- Pass 1: Normalize and detect issues ---
  const normalizedRows = rows.map((row, index) => {
    const csvRow = index + 2;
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

  if (issues.length > 0) {
    logger.warn({ issueCount: issues.length }, 'Data quality issues detected during import');
  }

  // --- Pass 3: Upsert artists ---
  const artistIdMap = new Map<string, string>();
  let artistsCreated = 0;
  let artistsSkipped = 0;

  for (const row of normalizedRows) {
    const artistKey = `${row.fullName}|${row.artistType}`;
    if (artistIdMap.has(artistKey)) {
      artistsSkipped++;
      continue;
    }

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

  return {
    artists: { created: artistsCreated, skipped: artistsSkipped },
    media: { created: mediaCreated, skipped: mediaSkipped },
    issues,
  };
}
