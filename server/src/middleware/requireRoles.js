const { ROLES } = require('../config/constants');
const { AppError } = require('../utils/AppError');

function createRequireRoles(...allowedInput) {
  if (Array.isArray(allowedInput[0]) && allowedInput.length > 1) {
    throw new Error('Pass roles as an array or as separate arguments, not both');
  }
  const allowed = Array.isArray(allowedInput[0]) ? allowedInput[0] : allowedInput;
  const invalid = allowed.filter((role) => !ROLES.includes(role));

  if (invalid.length > 0 || allowed.length === 0) {
    throw new Error(`Invalid allowed roles: ${allowed.join(', ') || 'none'}`);
  }

  return (req, _res, next) => {
    const role = req.organizationContext?.role;
    if (!role) {
      return next(new AppError(403, 'FORBIDDEN', 'Organization context required'));
    }
    if (!allowed.includes(role)) {
      return next(new AppError(403, 'FORBIDDEN', 'Insufficient role'));
    }
    return next();
  };
}

module.exports = { createRequireRoles };
