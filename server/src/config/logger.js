const pino = require('pino');

const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'authorization',
  'cookie',
  'password',
  'passwordHash',
  'token',
  'code',
  'payload',
  '*.password',
  '*.token',
];

function createLogger(env) {
  const options = {
    level: env.LOG_LEVEL,
    redact: { paths: REDACTED_PATHS, censor: '[Redacted]' },
  };

  if (env.NODE_ENV === 'development' && env.LOG_LEVEL !== 'silent') {
    options.transport = {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'SYS:standard' },
    };
  }

  return pino(options);
}

module.exports = { createLogger };
