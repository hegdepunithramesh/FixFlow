const mongoose = require('mongoose');
const { AppError } = require('../utils/AppError');
const tokenService = require('../services/token.service');
const { asyncHandler } = require('./asyncHandler');

function createAuthenticate(env) {
  return asyncHandler(async (req, _res, next) => {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    }

    let payload;
    try {
      payload = tokenService.verifyAccessToken(token, env);
    } catch {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired token');
    }

    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      !mongoose.isValidObjectId(payload.sub) ||
      typeof payload.ver !== 'number'
    ) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid token');
    }

    const User = require('../models/user.model');
    const user = await User.findById(payload.sub).select('status tokenVersion');
    if (!user) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid token');
    }
    if (user.status !== 'active') {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Account is not active');
    }
    if (payload.ver !== user.tokenVersion) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid token');
    }

    req.user = {
      id: user._id.toString(),
      status: user.status,
      tokenVersion: user.tokenVersion,
    };
    next();
  });
}

module.exports = { createAuthenticate };
