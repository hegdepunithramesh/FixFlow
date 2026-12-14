const request = require('supertest');

const { createTestApp } = require('../helpers/app');
const { createReadiness } = require('../../src/config/readiness');

describe('real readiness integration', () => {
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const timers = { setTimeout: jest.fn(() => 'timer'), clearTimeout: jest.fn() };
  const resolvers = [];
  const ensureCriticalIndexes = jest.fn(
    () =>
      new Promise((resolve) => {
        resolvers.push(resolve);
      }),
  );
  const readiness = createReadiness({
    logger,
    ensureCriticalIndexes,
    timers,
  });
  const app = createTestApp({ readiness });

  it('drives /health, /ready and /api through connection and reconnection', async () => {
    expect((await request(app).get('/health')).status).toBe(200);

    const initiallyUnready = await request(app).get('/ready');
    expect(initiallyUnready.status).toBe(503);
    expect(initiallyUnready.body.error.code).toBe('NOT_READY');

    const blocked = await request(app).get('/api/auth/me');
    expect(blocked.status).toBe(503);
    expect(blocked.body.error.code).toBe('NOT_READY');

    const firstInitialization = readiness.markConnected();
    expect((await request(app).get('/ready')).status).toBe(503);
    expect((await request(app).get('/api/auth/me')).status).toBe(503);

    resolvers[0]([]);
    await firstInitialization;

    expect((await request(app).get('/health')).status).toBe(200);
    expect((await request(app).get('/ready')).status).toBe(200);
    expect((await request(app).get('/api/auth/me')).status).toBe(401);

    readiness.markDisconnected();
    expect((await request(app).get('/health')).status).toBe(200);
    expect((await request(app).get('/ready')).status).toBe(503);
    expect((await request(app).get('/api/auth/me')).status).toBe(503);

    const secondInitialization = readiness.markConnected();
    expect((await request(app).get('/ready')).status).toBe(503);

    resolvers[1]([]);
    await secondInitialization;

    expect(ensureCriticalIndexes).toHaveBeenCalledTimes(2);
    expect((await request(app).get('/ready')).status).toBe(200);
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });
});
