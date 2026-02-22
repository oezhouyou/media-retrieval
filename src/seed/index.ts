import * as fs from 'fs';
import * as path from 'path';
import { importCsv } from '../services/csv.service';
import { logger } from '../utils/logger';
import { prisma } from '../config/database';

async function seed() {
  const csvPath = path.resolve(process.cwd(), process.env.CSV_PATH ?? './reference/media.csv');
  logger.info({ csvPath }, 'Starting CSV seed');

  if (!fs.existsSync(csvPath)) {
    logger.error({ csvPath }, 'CSV file not found');
    process.exit(1);
  }

  const csvText = fs.readFileSync(csvPath, 'utf-8');
  const result = await importCsv(csvText);

  // Log data quality issues individually for visibility
  if (result.issues.length > 0) {
    for (const issue of result.issues) {
      logger.warn(issue, 'Data quality issue');
    }
  }

  logger.info(
    {
      artists: result.artists,
      media: result.media,
      issueCount: result.issues.length,
    },
    'Seed complete',
  );
}

seed()
  .catch((err) => {
    logger.error({ err }, 'Seed failed');
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
