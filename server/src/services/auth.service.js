const User = require('../models/user.model');
const { AppError } = require('../utils/AppError');
const passwordUtils = require('../utils/password');
const { toSafeUser } = require('../utils/safeUser');
const tokenService = require('./token.service');

function isDuplicateKeyError(error) {
  return Boolean(error && error.code === 11000);
}

function invalidCredentials() {
  return new AppError(401, 'UNAUTHENTICATED', 'Invalid email or password');
}

async function register({ name, email, password }) {
  const existing = await User.findOne({ email }).select('_id');
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
  }

  const passwordHash = await passwordUtils.hashPassword(password);

  try {
    const user = await User.create({ name, email, passwordHash });
    return toSafeUser(user);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
    }
    throw error;
  }
}

async function login({ email, password: plainPassword }, env, context) {
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user) {
    await passwordUtils.compareWithDummy(plainPassword);
    throw invalidCredentials();
  }

  if (!(await passwordUtils.verifyPassword(plainPassword, user.passwordHash))) {
    throw invalidCredentials();
  }
  if (user.status !== 'active') {
    throw invalidCredentials();
  }

  const refreshToken = await tokenService.createInitialSession(user._id, env, context);
  return {
    user: toSafeUser(user),
    accessToken: tokenService.issueAccessToken(user, env),
    refreshToken,
  };
}

async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication failed');
  return toSafeUser(user);
}

module.exports = { register, login, getCurrentUser };
