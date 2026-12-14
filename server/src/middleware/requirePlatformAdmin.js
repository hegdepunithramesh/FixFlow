const PlatformAdmin = require('../models/platformAdmin.model');
const { AppError } = require('../utils/AppError');
const { asyncHandler } = require('./asyncHandler');

function createRequirePlatformAdmin() {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user?.id) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    }

    const platformAdmin = await PlatformAdmin.findOne({
      userId: req.user.id,
      status: 'ACTIVE',
    }).select('userId status grantedAt');

    if (!platformAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'Platform Super Admin privileges required');
    }

    req.platformAdmin = platformAdmin;
    next();
  });
}

module.exports = { createRequirePlatformAdmin };
