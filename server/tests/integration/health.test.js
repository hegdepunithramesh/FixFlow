const request = require('supertest');
const { createTestApp } = require('../helpers/app');

describe('health endpoints', () => {
  it('reports process liveness without database state', async () => {
    const response = await request(createTestApp()).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { status: 'ok' } });
  });

  it('reports ready when the database state is connected', async () => {
    const response = await request(createTestApp({ getDatabaseState: () => 1 })).get('/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: { status: 'ready', database: 'connected' },
    });
  });

  it('reports 503 when the database state is not connected', async () => {
    const response = await request(createTestApp({ getDatabaseState: () => 0 })).get('/ready');

    expect(response.status).toBe(503);
    expect(response.body.error).toEqual({ code: 'NOT_READY', message: 'Application is not ready' });
  });

  it('does not expose infrastructure details', async () => {
    const response = await request(createTestApp({ getDatabaseState: () => 1 })).get('/ready');

    expect(JSON.stringify(response.body)).not.toMatch(
      /mongodb|mongoose|uri|host|stack|connectionstring/i,
    );
  });
});
