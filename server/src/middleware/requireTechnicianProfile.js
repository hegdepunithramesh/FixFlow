const TechnicianProfile = require('../models/technicianProfile.model');
const { AppError } = require('../utils/AppError');
const { asyncHandler } = require('./asyncHandler');

/** Requires a global TechnicianProfile; organization access is still checked per issue assignment. */
function createRequireTechnicianProfile() {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user?.id) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    }

    const profile = await TechnicianProfile.findOne({ userId: req.user.id }).select(
      'userId verificationStatus availability',
    );
    if (!profile) {
      throw new AppError(403, 'FORBIDDEN', 'Technician profile required');
    }

    req.technicianProfile = profile;
    next();
  });
}

module.exports = { createRequireTechnicianProfile };
