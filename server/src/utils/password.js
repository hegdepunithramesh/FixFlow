const bcrypt = require('bcrypt');

const SALT_ROUNDS = 12;

// Used only to equalize timing when an account does not exist.
const DUMMY_HASH = bcrypt.hashSync('fixflow-dummy-password', SALT_ROUNDS);

async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

async function verifyPassword(plainPassword, passwordHash) {
  return bcrypt.compare(plainPassword, passwordHash);
}

async function compareWithDummy(plainPassword) {
  return bcrypt.compare(plainPassword, DUMMY_HASH);
}

module.exports = { hashPassword, verifyPassword, compareWithDummy, DUMMY_HASH, SALT_ROUNDS };
