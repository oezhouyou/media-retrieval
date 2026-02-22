import request from 'supertest';
import { createApp } from '../../src/app';
import { testIds } from '../setup';

const app = createApp();

describe('GET /api/media/:id', () => {
  it('returns media item with artist details', async () => {
    const res = await request(app).get(`/api/media/${testIds.darkTowerId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.mediaName).toBe('The Dark Tower');
    expect(res.body.data.mediaType).toBe('Book');
    expect(res.body.data.artist).toBeDefined();
    expect(res.body.data.artist.fullName).toBe('Stephen King');
  });

  it('returns 404 for non-existent media', async () => {
    const res = await request(app).get(
      '/api/media/00000000-0000-0000-0000-000000000000',
    );
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 for invalid UUID', async () => {
    const res = await request(app).get('/api/media/not-a-uuid');
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error', 'Validation Error');
  });
});

describe('GET /health', () => {
  it('returns health check with database status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
    expect(res.body).toHaveProperty('timestamp');
  });
});

describe('GET /nonexistent', () => {
  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/nonexistent');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not Found');
  });
});
