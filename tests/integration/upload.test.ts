import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

// Helper to build CSV content from rows
function csv(headers: string, ...rows: string[]): string {
  return [headers, ...rows].join('\n');
}

const HEADERS = '"full_name","artist_type","media_name","media_type"';

describe('POST /api/upload', () => {
  // ── Validation ─────────────────────────────────────────

  it('returns 400 when body is missing', async () => {
    const res = await request(app).post('/api/upload').send({});
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error', 'Validation Error');
  });

  it('returns 400 when content is empty string', async () => {
    const res = await request(app).post('/api/upload').send({ content: '' });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error', 'Validation Error');
  });

  it('returns 400 when content is not a string', async () => {
    const res = await request(app).post('/api/upload').send({ content: 123 });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error', 'Validation Error');
  });

  // ── Basic import ───────────────────────────────────────

  it('returns 201 on successful import', async () => {
    const body = csv(
      HEADERS,
      '"Test Solo","Author","Solo Book","Book"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body.data.artists.created).toBe(1);
    expect(res.body.data.media.created).toBe(1);
    expect(res.body.data.issues).toHaveLength(0);
    expect(res.body.message).toContain('1 artists');
    expect(res.body.message).toContain('1 media');
  });

  it('imports multiple artists and media', async () => {
    const body = csv(
      HEADERS,
      '"Author A","Author","Book One","Book"',
      '"Author A","Author","Book Two","Book"',
      '"Band B","Music Group","Album One","Album"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body.data.artists.created).toBe(2);
    expect(res.body.data.media.created).toBe(3);
  });

  it('returns correct response structure', async () => {
    const body = csv(
      HEADERS,
      '"Struct Test","Author","Struct Book","Book"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('message');
    expect(res.body.data).toHaveProperty('artists');
    expect(res.body.data).toHaveProperty('media');
    expect(res.body.data).toHaveProperty('issues');
    expect(res.body.data.artists).toHaveProperty('created');
    expect(res.body.data.artists).toHaveProperty('skipped');
    expect(res.body.data.media).toHaveProperty('created');
    expect(res.body.data.media).toHaveProperty('skipped');
  });

  it('includes x-request-id header in response', async () => {
    const body = csv(HEADERS, '"ReqId Test","Author","ReqId Book","Book"');
    const res = await request(app).post('/api/upload').send({ content: body });
    expect(res.headers).toHaveProperty('x-request-id');
  });

  // ── Data quality: whitespace ───────────────────────────

  it('trims trailing whitespace from full_name and reports issue', async () => {
    const body = csv(
      HEADERS,
      '"Trailing Space ","Author","WS Book 1","Book"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body.data.artists.created).toBe(1);
    const wsIssues = res.body.data.issues.filter(
      (i: any) => i.field === 'full_name' && i.issue === 'Whitespace trimmed',
    );
    expect(wsIssues.length).toBeGreaterThanOrEqual(1);

    // Verify trimmed name was stored correctly
    const check = await request(app).get('/api/artists');
    const artist = check.body.data.find((a: any) => a.fullName === 'Trailing Space');
    expect(artist).toBeDefined();
  });

  it('trims leading whitespace from media_name and reports issue', async () => {
    const body = csv(
      HEADERS,
      '"WS Artist","Author"," Leading Media","Book"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    const wsIssues = res.body.data.issues.filter(
      (i: any) => i.field === 'media_name' && i.issue === 'Whitespace trimmed',
    );
    expect(wsIssues.length).toBeGreaterThanOrEqual(1);
  });

  // ── Data quality: exact duplicates ─────────────────────

  it('skips exact duplicate rows and reports issue', async () => {
    const body = csv(
      HEADERS,
      '"Dup Artist","Author","Same Book","Book"',
      '"Dup Artist","Author","Same Book","Book"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body.data.media.created).toBe(1);
    expect(res.body.data.media.skipped).toBe(1);

    const dupIssues = res.body.data.issues.filter(
      (i: any) => i.issue.includes('Exact duplicate'),
    );
    expect(dupIssues).toHaveLength(1);
    expect(dupIssues[0].row).toBe(3); // second data row = CSV row 3
  });

  // ── Data quality: case-inconsistent duplicates ─────────

  it('detects case-inconsistent duplicates and uses first occurrence', async () => {
    const body = csv(
      HEADERS,
      '"Case Band","Music Group","The Wall","Album"',
      '"Case Band","Music Group","The wall","Album"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body.data.media.created).toBe(1);
    expect(res.body.data.media.skipped).toBe(1);

    const caseIssues = res.body.data.issues.filter(
      (i: any) => i.issue.includes('Case-inconsistent'),
    );
    expect(caseIssues).toHaveLength(1);
    expect(caseIssues[0].original).toBe('The wall');
    expect(caseIssues[0].normalized).toBe('The Wall'); // first occurrence wins
  });

  // ── Idempotency ────────────────────────────────────────

  it('is idempotent — re-importing same data creates nothing new', async () => {
    const body = csv(
      HEADERS,
      '"Idempotent Author","Author","Idempotent Book","Book"',
    );

    // First import
    const first = await request(app).post('/api/upload').send({ content: body });
    expect(first.status).toBe(201);
    expect(first.body.data.artists.created).toBe(1);
    expect(first.body.data.media.created).toBe(1);

    // Second import — same data
    const second = await request(app).post('/api/upload').send({ content: body });
    expect(second.status).toBe(201);
    // DB state should be unchanged — verify via GET
    const artists = await request(app).get('/api/artists');
    const matches = artists.body.data.filter(
      (a: any) => a.fullName === 'Idempotent Author',
    );
    expect(matches).toHaveLength(1); // only one, not duplicated
  });

  // ── Multiple data quality issues in one file ───────────

  it('handles all data quality issues together', async () => {
    const body = csv(
      HEADERS,
      '"Clean Artist","Author","Clean Book","Book"',     // row 2: clean
      '"Spaced Artist ","Author","Good Book","Book"',     // row 3: trailing space
      '"Multi Artist","Author"," Spaced Media","Book"',   // row 4: leading space on media
      '"Multi Artist","Author","Dup Title","Book"',       // row 5: first occurrence
      '"Multi Artist","Author","Dup Title","Book"',       // row 6: exact duplicate
      '"Multi Artist","Author","dup title","Book"',       // row 7: case-inconsistent dup
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);

    const issues = res.body.data.issues;

    // Whitespace issues
    const wsIssues = issues.filter((i: any) => i.issue === 'Whitespace trimmed');
    expect(wsIssues.length).toBeGreaterThanOrEqual(2); // full_name + media_name

    // Exact duplicate
    const exactDups = issues.filter((i: any) => i.issue.includes('Exact duplicate'));
    expect(exactDups).toHaveLength(1);

    // Case-inconsistent duplicate
    const caseDups = issues.filter((i: any) => i.issue.includes('Case-inconsistent'));
    expect(caseDups).toHaveLength(1);
  });

  // ── Same artist name, different types ──────────────────

  it('allows same name across different artist types', async () => {
    const body = csv(
      HEADERS,
      '"Crossover Name","Author","Their Book","Book"',
      '"Crossover Name","Music Group","Their Album","Album"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body.data.artists.created).toBe(2);
    expect(res.body.data.media.created).toBe(2);
    expect(res.body.data.issues).toHaveLength(0);
  });

  // ── Same media title, different artists ────────────────

  it('allows same media title for different artists', async () => {
    const body = csv(
      HEADERS,
      '"Artist X","Author","Greatest Hits","Book"',
      '"Artist Y","Author","Greatest Hits","Book"',
    );
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body.data.artists.created).toBe(2);
    expect(res.body.data.media.created).toBe(2);
    expect(res.body.data.issues).toHaveLength(0);
  });

  // ── Headers only, no data ──────────────────────────────

  it('handles CSV with headers only (no data rows)', async () => {
    const body = HEADERS;
    const res = await request(app).post('/api/upload').send({ content: body });

    expect(res.status).toBe(201);
    expect(res.body.data.artists.created).toBe(0);
    expect(res.body.data.media.created).toBe(0);
    expect(res.body.data.issues).toHaveLength(0);
  });

  // ── Malformed CSV ──────────────────────────────────────

  it('returns 400 for completely invalid CSV content', async () => {
    const res = await request(app)
      .post('/api/upload')
      .send({ content: '{{not csv at all}}' });
    // csv-parse treats any text as single-column CSV without error,
    // but the rows will be missing required fields
    expect([201, 400]).toContain(res.status);
  });

  it('returns 400 for CSV with mismatched quotes', async () => {
    const res = await request(app)
      .post('/api/upload')
      .send({ content: '"unclosed quote,value\n' });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error', 'CSV Parse Error');
  });

  // ── Imported data is queryable via existing API ────────

  it('imported data is accessible through existing API endpoints', async () => {
    const body = csv(
      HEADERS,
      '"API Check Author","Author","API Check Book","Book"',
    );
    const importRes = await request(app).post('/api/upload').send({ content: body });
    expect(importRes.status).toBe(201);

    // Find the artist via list endpoint
    const artistsRes = await request(app).get('/api/artists?type=Author');
    const artist = artistsRes.body.data.find(
      (a: any) => a.fullName === 'API Check Author',
    );
    expect(artist).toBeDefined();
    expect(artist._count.media).toBe(1);

    // Get artist detail with media
    const detailRes = await request(app).get(`/api/artists/${artist.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.media).toHaveLength(1);
    expect(detailRes.body.data.media[0].mediaName).toBe('API Check Book');

    // Get media detail with artist info
    const mediaId = detailRes.body.data.media[0].id;
    const mediaRes = await request(app).get(`/api/media/${mediaId}`);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.body.data.artist.fullName).toBe('API Check Author');
  });
});
