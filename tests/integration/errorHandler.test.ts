import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

describe('Error handling', () => {
  // ── Security headers ───────────────────────────────────

  it('includes security headers in responses', async () => {
    const res = await request(app).get('/health');
    expect(res.headers).toHaveProperty('x-content-type-options', 'nosniff');
    expect(res.headers).toHaveProperty('x-frame-options');
  });

  it('includes x-request-id in all responses', async () => {
    const res = await request(app).get('/health');
    expect(res.headers).toHaveProperty('x-request-id');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('echoes back provided x-request-id', async () => {
    const customId = 'test-trace-id-12345';
    const res = await request(app)
      .get('/health')
      .set('x-request-id', customId);
    expect(res.headers['x-request-id']).toBe(customId);
  });

  // ── CORS ───────────────────────────────────────────────

  it('includes CORS headers', async () => {
    const res = await request(app)
      .options('/api/artists')
      .set('Origin', 'http://example.com');
    expect(res.headers).toHaveProperty('access-control-allow-origin');
  });

  // ── 404 handling ───────────────────────────────────────

  it('returns structured 404 for unknown routes', async () => {
    const res = await request(app).get('/nonexistent/path');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: 'Not Found',
      message: 'Route not found',
    });
  });

  // ── Malformed JSON ─────────────────────────────────────

  it('returns 400 for malformed JSON body', async () => {
    const res = await request(app)
      .post('/api/upload')
      .set('Content-Type', 'application/json')
      .send('{invalid json}');
    expect(res.status).toBe(400);
  });

  // ── CSV parse errors ───────────────────────────────────

  it('returns 400 with CSV Parse Error for malformed CSV', async () => {
    const res = await request(app)
      .post('/api/upload')
      .send({ content: '"unclosed,quote\n' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('CSV Parse Error');
    expect(res.body).toHaveProperty('message');
  });

  // ── Zod validation ─────────────────────────────────────

  it('returns structured Validation Error with field details', async () => {
    const res = await request(app).get('/api/artists/not-a-uuid');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation Error');
    expect(res.body).toHaveProperty('details');
  });

  // ── Not Found via service ──────────────────────────────

  it('returns structured Not Found for non-existent resources', async () => {
    const res = await request(app).get('/api/artists/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/NotFoundError|Not Found/);
    expect(res.body).toHaveProperty('message');
  });
});
