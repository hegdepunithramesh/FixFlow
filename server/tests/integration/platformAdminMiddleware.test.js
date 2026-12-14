const express = require('express');
const request = require('supertest');

const { startTestDb } = require('../helpers/testDb');
const { makeTestEnv } = require('../helpers/testEnv');
const { createLogger } = require('../../src/config/logger');
const { createUser, bearer } = require('../helpers/organizationHelper');
const { ensureCriticalIndexes } = require('../../src/config/indexes');
const { createAuthenticate } = require('../../src/middleware/authenticate');
const { createRequirePlatformAdmin } = require('../../src/middleware/requirePlatformAdmin');
const { createErrorHandler } = require('../../src/middleware/errorHandler');
const PlatformAdmin = require('../../src/models/platformAdmin.model');
const PlatformAuditLog = require('../../src/models/platformAuditLog.model');
const { bootstrapSuperAdminByEmail } = require('../../scripts/bootstrapSuperAdmin');
const { revokePlatformAdmin } = require('../../src/services/platformAdmin.service');

describe('PlatformAdmin bootstrap CLI and middleware', () => {
  let db;
  let env;
  let app;

  beforeAll(async () => {
    db = await startTestDb();
    await ensureCriticalIndexes();
    env = makeTestEnv();

    app = express();
    app.use(express.json());
    app.get(
      '/platform/check',
      createAuthenticate(env),
      createRequirePlatformAdmin(),
      (req, res) => {
        res.status(200).json({ userId: req.platformAdmin.userId.toString() });
      },
    );
    app.use(createErrorHandler(createLogger(env)));
  });

  afterAll(async () => {
    await db?.stop();
  });

  beforeEach(async () => {
    await Promise.all([PlatformAdmin.deleteMany({}), PlatformAuditLog.collection.deleteMany({})]);
  });

  it('bootstraps a Super Admin via CLI helper and allows access when ACTIVE, rejects when REVOKED', async () => {
    const user = await createUser({ email: 'superadmin@example.com' });
    const regularUser = await createUser({ email: 'regular@example.com' });

    const deniedBefore = await request(app).get('/platform/check').set(bearer(user, env));
    expect(deniedBefore.status).toBe(403);

    const bootstrapped = await bootstrapSuperAdminByEmail({
      email: 'SUPERADMIN@example.com',
      reason: 'Initial owner',
    });
    expect(bootstrapped.created).toBe(true);
    expect(bootstrapped.platformAdmin.status).toBe('ACTIVE');

    const allowed = await request(app).get('/platform/check').set(bearer(user, env));
    expect(allowed.status).toBe(200);
    expect(allowed.body.userId).toBe(user._id.toString());

    const regularDenied = await request(app).get('/platform/check').set(bearer(regularUser, env));
    expect(regularDenied.status).toBe(403);

    await revokePlatformAdmin({
      targetUserId: user._id,
      actorId: user._id,
      reason: 'Rotation test',
    });

    const deniedAfterRevoke = await request(app).get('/platform/check').set(bearer(user, env));
    expect(deniedAfterRevoke.status).toBe(403);

    expect(await PlatformAuditLog.countDocuments({ action: 'platform_admin.granted' })).toBe(1);
    expect(await PlatformAuditLog.countDocuments({ action: 'platform_admin.revoked' })).toBe(1);
  });
});
