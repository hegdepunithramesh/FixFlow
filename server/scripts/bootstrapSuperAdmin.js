require('dotenv').config();

const { parseEnv } = require('../src/config/env');
const { createLogger } = require('../src/config/logger');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const { ensureCriticalIndexes } = require('../src/config/indexes');
const User = require('../src/models/user.model');
const { grantPlatformAdmin } = require('../src/services/platformAdmin.service');
const { AppError } = require('../src/utils/AppError');

function parseCliArgs(argv) {
  const args = {};
  for (const entry of argv) {
    if (entry.startsWith('--email=')) args.email = entry.slice('--email='.length);
    if (entry.startsWith('--reason=')) args.reason = entry.slice('--reason='.length);
  }
  return args;
}

async function bootstrapSuperAdminByEmail({ email, reason = 'CLI bootstrap' }) {
  const normalizedEmail = String(email || '')
    .trim()
    .toLowerCase();
  if (!normalizedEmail) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Super Admin email is required');
  }

  const user = await User.findOne({ email: normalizedEmail }).select('_id email status');
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', `No user found for email ${normalizedEmail}`);
  }

  return grantPlatformAdmin({
    targetUserId: user._id,
    actorId: null,
    reason,
    source: 'cli',
  });
}

async function main() {
  const env = parseEnv(process.env);
  const logger = createLogger(env);
  const cli = parseCliArgs(process.argv.slice(2));
  const email = cli.email || process.env.SUPER_ADMIN_EMAIL;
  const reason = cli.reason || 'CLI bootstrap';

  await connectDatabase(env, logger);
  try {
    await ensureCriticalIndexes(logger);
    const result = await bootstrapSuperAdminByEmail({ email, reason });
    logger.info(
      {
        userId: result.platformAdmin.userId,
        status: result.platformAdmin.status,
        created: result.created,
      },
      'Super Admin bootstrap completed',
    );
  } finally {
    await disconnectDatabase(logger);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Super Admin bootstrap failed:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { bootstrapSuperAdminByEmail, parseCliArgs };
