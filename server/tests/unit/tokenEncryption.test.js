const { encryptToken, decryptToken } = require('../../src/utils/tokenEncryption');
const { makeTestEnv } = require('../helpers/testEnv');

const PREVIOUS_KEY = 'AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=';

describe('token envelope encryption', () => {
  it('round-trips a token with the active key', () => {
    const env = makeTestEnv();
    const envelope = encryptToken('raw-token-value', env);
    const result = decryptToken(envelope, env);

    expect(result).toEqual({ status: 'ok', value: 'raw-token-value' });
    expect(envelope.ciphertext).not.toContain('raw-token-value');
    expect(envelope.keyId).toBe('v1');
  });

  it('selects the previous key by key id during rotation', () => {
    const encryptEnv = makeTestEnv({
      REFRESH_TOKEN_ENCRYPTION_KEY: PREVIOUS_KEY,
      REFRESH_TOKEN_ENCRYPTION_KEY_ID: 'v0',
    });
    const envelope = encryptToken('older-token', encryptEnv);
    expect(envelope.keyId).toBe('v0');

    const decryptEnv = makeTestEnv({
      REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY: PREVIOUS_KEY,
      REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID: 'v0',
    });

    expect(decryptToken(envelope, decryptEnv)).toEqual({
      status: 'ok',
      value: 'older-token',
    });
  });

  it('reports a missing key as unavailable', () => {
    const env = makeTestEnv();
    const result = decryptToken({ keyId: 'v-unknown', iv: '', authTag: '', ciphertext: '' }, env);

    expect(result).toEqual({ status: 'key_unavailable' });
  });

  it('reports an authentication-tag failure as a security failure', () => {
    const env = makeTestEnv();
    const envelope = encryptToken('raw-token-value', env);
    envelope.ciphertext = Buffer.from('tampered').toString('base64');

    expect(decryptToken(envelope, env)).toEqual({ status: 'auth_failed' });
  });
});
