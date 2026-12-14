const { AppError } = require('./AppError');

function assertOrganizationRole(context, allowedRoles) {
  const role = context?.role;
  if (!role || !allowedRoles.includes(role)) {
    throw new AppError(403, 'FORBIDDEN', 'Insufficient role');
  }
}

module.exports = { assertOrganizationRole };
