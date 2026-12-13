const { Writable } = require('node:stream');
const { createLogger } = require('../../src/config/logger');
const { makeTestEnv } = require('../helpers/testEnv');

describe('structured logging', () => {
  it('redacts tokens, passwords, cookies and encryption keys', () => {
    let output = '';
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        output += chunk.toString();
        callback();
      },
    });

    const logger = createLogger(makeTestEnv({ LOG_LEVEL: 'info' }), stream);
    logger.info(
      {
        password: 'super-secret-password',
        refreshToken: 'super-secret-token',
        encryptionKey: 'super-secret-key',
        req: { headers: { authorization: 'Bearer secret', cookie: 'secret' } },
      },
      'sensitive check',
    );

    expect(output).toContain('[Redacted]');
    expect(output).not.toContain('super-secret-password');
    expect(output).not.toContain('super-secret-token');
    expect(output).not.toContain('super-secret-key');
    expect(output).not.toContain('Bearer secret');
  });
});
