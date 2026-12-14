const request = require('supertest');

const { createTestApp } = require('../helpers/app');

function fakeReadiness(ready) {
  return {
    isReady: () => ready,
    snapshot: () => ({ ready }),
  };
}

describe('readiness gate', () => {
  it('keeps /health live when MongoDB is unavailable', async () => {
    const app = createTestApp({
      getDatabaseState: () => 0,
      readiness: fakeReadiness(false),
    });

    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { status: 'ok' } });
  });

  it('returns 503 from /ready until indexes are verified', async () => {
    const unready = createTestApp({ readiness: fakeReadiness(false) });
    const ready = createTestApp({ readiness: fakeReadiness(true) });

    const unreadyResponse = await request(unready).get('/ready');
    expect(unreadyResponse.status).toBe(503);
    expect(unreadyResponse.body.error).toEqual({
      code: 'NOT_READY',
      message: 'Application is not ready',
    });

    const readyResponse = await request(ready).get('/ready');
    expect(readyResponse.status).toBe(200);
    expect(readyResponse.body).toEqual({
      success: true,
      data: { status: 'ready', database: 'connected' },
    });
  });

  it('blocks normal /api traffic while unready', async () => {
    const app = createTestApp({ readiness: fakeReadiness(false) });

    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('NOT_READY');
    expect(JSON.stringify(response.body)).not.toMatch(/mongodb|mongoose|uri|stack|index/i);
  });

  it('opens /api traffic once readiness succeeds', async () => {
    const app = createTestApp({ readiness: fakeReadiness(true) });

    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
