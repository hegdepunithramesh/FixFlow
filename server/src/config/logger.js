const pino = require('pino');

const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'authorization',
  'cookie',
  'password',
  'passwordHash',
  'token',
  'refreshToken',
  'tokenHash',
  'encryptedToken',
  'ciphertext',
  'authTag',
  'iv',
  'encryptionKey',
  'REFRESH_TOKEN_ENCRYPTION_KEY',
  'FINGERPRINT_HASH_SECRET',
  'code',
  'payload',
  '*.password',
  '*.token',
];

function createLogger(env, stream) {
  const options = {
    level: env.LOG_LEVEL,
    redact: { paths: REDACTED_PATHS, censor: '[Redacted]' },
  };

  if (!stream && env.NODE_ENV === 'development' && env.LOG_LEVEL !== 'silent') {
    options.transport = {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'SYS:standard' },
    };
  }

  return stream ? pino(options, stream) : pino(options);
}

module.exports = { createLogger };
