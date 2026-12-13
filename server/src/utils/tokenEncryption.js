const crypto = require('node:crypto');

function keyMaterial(env) {
  const keys = new Map();
  keys.set(env.REFRESH_TOKEN_ENCRYPTION_KEY_ID, {
    id: env.REFRESH_TOKEN_ENCRYPTION_KEY_ID,
    key: Buffer.from(env.REFRESH_TOKEN_ENCRYPTION_KEY, 'base64'),
  });

  if (env.REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY && env.REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID) {
    keys.set(env.REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID, {
      id: env.REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID,
      key: Buffer.from(env.REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY, 'base64'),
    });
  }

  return keys;
}

function encryptToken(rawToken, env) {
  const active = keyMaterial(env).get(env.REFRESH_TOKEN_ENCRYPTION_KEY_ID);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', active.key, iv);
  const ciphertext = Buffer.concat([cipher.update(rawToken, 'utf8'), cipher.final()]);

  return {
    keyId: active.id,
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
}

/**
 * Returns { status: 'ok', value }, { status: 'key_unavailable' } or
 * { status: 'auth_failed' }. No raw token or key is logged.
 */
function decryptToken(envelope, env) {
  const entry = keyMaterial(env).get(envelope.keyId);
  if (!entry) return { status: 'key_unavailable' };

  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      entry.key,
      Buffer.from(envelope.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(envelope.authTag, 'base64'));
    const value = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    return { status: 'ok', value };
  } catch {
    return { status: 'auth_failed' };
  }
}

module.exports = { encryptToken, decryptToken, keyMaterial };
