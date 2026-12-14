const crypto = require('node:crypto');

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const JOIN_CODE_LENGTH = 8;

function generateJoinCode() {
  let code = '';
  for (let i = 0; i < JOIN_CODE_LENGTH; i += 1) {
    code += JOIN_CODE_ALPHABET[crypto.randomInt(0, JOIN_CODE_ALPHABET.length)];
  }
  return code;
}

function normalizeJoinCode(rawCode) {
  return String(rawCode || '')
    .trim()
    .toUpperCase();
}

function hashJoinCode(rawCode) {
  return crypto.createHash('sha256').update(normalizeJoinCode(rawCode)).digest('hex');
}

function verifyJoinCode(rawCode, storedHash) {
  if (!rawCode || !storedHash) return false;
  const candidateHash = hashJoinCode(rawCode);
  const candidateBuf = Buffer.from(candidateHash, 'utf8');
  const storedBuf = Buffer.from(String(storedHash), 'utf8');
  if (candidateBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(candidateBuf, storedBuf);
}

module.exports = {
  generateJoinCode,
  normalizeJoinCode,
  hashJoinCode,
  verifyJoinCode,
};
