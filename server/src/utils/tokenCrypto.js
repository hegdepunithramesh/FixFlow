const crypto = require('node:crypto');

const RAW_TOKEN_BYTES = 48;

function generateOpaqueToken() {
  return crypto.randomBytes(RAW_TOKEN_BYTES).toString('base64url');
}

function hashOpaqueToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashFingerprint(value, secret, label) {
  if (!value) return null;
  return crypto.createHmac('sha256', secret).update(`${label}:${value}`).digest('hex');
}

module.exports = { generateOpaqueToken, hashOpaqueToken, hashFingerprint, RAW_TOKEN_BYTES };
