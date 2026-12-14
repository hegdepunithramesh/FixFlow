const Organization = require('../models/organization.model');
const Membership = require('../models/membership.model');
const { AppError } = require('../utils/AppError');
const { objectIdSchema } = require('../validations/common.schema');
const { ORGANIZATION_STATUSES } = require('../config/constants');
const { asyncHandler } = require('./asyncHandler');

function createOrganizationContext() {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user?.id) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    }

    const parsedId = objectIdSchema.safeParse(req.params.organizationId);
    if (!parsedId.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid organization ID', {
        organizationId: ['Invalid identifier'],
      });
    }

    const organizationId = parsedId.data;
    const organization = await Organization.findById(organizationId).select(
      'name slug type description address city state pinCode visibility joining.directJoiningEnabled joining.requireJoinCode joining.joinCodeRotatedAt status createdBy',
    );
    if (!organization) {
      // Same response as missing membership to reduce organization ID enumeration.
      throw new AppError(403, 'FORBIDDEN', 'Not a member of this organization');
    }

    const membership = await Membership.findOne({
      organizationId,
      userId: req.user.id,
      status: 'ACTIVE',
    }).select('role status');
    if (!membership) {
      throw new AppError(403, 'FORBIDDEN', 'Not a member of this organization');
    }

    if (organization.status !== ORGANIZATION_STATUSES[0]) {
      throw new AppError(409, 'ORGANIZATION_ARCHIVED', 'Organization is archived');
    }

    req.organizationContext = {
      organization,
      membership,
      role: membership.role,
    };

    next();
  });
}

module.exports = { createOrganizationContext };
