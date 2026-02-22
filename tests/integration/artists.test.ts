import request from 'supertest';
import { createApp } from '../../src/app';
import { testIds } from '../setup';

const app = createApp();

describe('GET /api/artists', () => {
  it('returns all artists', async () => {
    const res = await request(app).get('/api/artists');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(2);
    expect(res.body).toHaveProperty('count', 2);
  });

  it('each artist includes a media count', async () => {
    const res = await request(app).get('/api/artists');
    expect(res.status).toBe(200);
    for (const artist of res.body.data) {
      expect(artist).toHaveProperty('_count');
      expect(artist._count).toHaveProperty('media');
    }
  });

  it('filters artists by type (case-insensitive)', async () => {
    const res = await request(app).get('/api/artists?type=author');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.data[0].fullName).toBe('Stephen King');
  });

  it('returns empty array for non-matching type', async () => {
    const res = await request(app).get('/api/artists?type=nonexistent');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
    expect(res.body.count).toBe(0);
  });
});

describe('GET /api/artists/:id', () => {
  it('returns artist with media', async () => {
    const res = await request(app).get(`/api/artists/${testIds.stephenKingId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.fullName).toBe('Stephen King');
    expect(res.body.data.artistType).toBe('Author');
    expect(Array.isArray(res.body.data.media)).toBe(true);
    expect(res.body.data.media).toHaveLength(2);
  });

  it('returns 404 for non-existent artist', async () => {
    const res = await request(app).get(
      '/api/artists/00000000-0000-0000-0000-000000000000',
    );
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 for invalid UUID', async () => {
    const res = await request(app).get('/api/artists/not-a-uuid');
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error', 'Validation Error');
  });
});

describe('GET /api/artists/:id/media', () => {
  it('returns all media for an artist', async () => {
    const res = await request(app).get(
      `/api/artists/${testIds.stephenKingId}/media`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.count).toBe(2);
    // Each media item includes embedded artist info
    expect(res.body.data[0].artist.fullName).toBe('Stephen King');
  });

  it('returns 404 for non-existent artist', async () => {
    const res = await request(app).get(
      '/api/artists/00000000-0000-0000-0000-000000000000/media',
    );
    expect(res.status).toBe(404);
  });
});
