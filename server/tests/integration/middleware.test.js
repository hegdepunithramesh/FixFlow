const express = require('express');
const request = require('supertest');
const { createTestApp } = require('../helpers/app');
const { AppError } = require('../../src/utils/AppError');
const { createErrorHandler } = require('../../src/middleware/errorHandler');
const { makeTestEnv } = require('../helpers/testEnv');
const { createLogger } = require('../../src/config/logger');

describe('HTTP middleware', () => {
  it('returns a consistent 404 envelope', async () => {
    const response = await request(createTestApp()).get('/api/unknown');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Endpoint not found' },
    });
  });

  it('rejects a mutation with an untrusted Origin', async () => {
    const response = await request(createTestApp())
      .post('/api/unknown')
      .set('Origin', 'https://evil.example');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('accepts a trusted Referer when Origin is absent', async () => {
    const response = await request(createTestApp())
      .post('/api/unknown')
      .set('Referer', 'http://localhost:5173/issues');

    expect(response.status).toBe(404);
  });

  it('rejects a mutation with neither Origin nor Referer', async () => {
    const response = await request(createTestApp()).post('/api/unknown');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('maps operational errors and keeps details in the envelope', async () => {
    const app = express();
    app.get('/boom', () => {
      throw new AppError(409, 'CONFLICT', 'Stale version', { currentVersion: 7 });
    });
    app.use(createErrorHandler(createLogger(makeTestEnv())));

    const response = await request(app).get('/boom');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'CONFLICT',
        message: 'Stale version',
        details: { currentVersion: 7 },
      },
    });
  });

  it('maps malformed JSON to a 400 response', async () => {
    const app = express();
    app.use(express.json());
    app.post('/body', (_req, res) => res.status(200).json({ ok: true }));
    app.use(createErrorHandler(createLogger(makeTestEnv())));

    const response = await request(app)
      .post('/body')
      .set('Content-Type', 'application/json')
      .send('{bad json');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('BAD_REQUEST');
  });
});
