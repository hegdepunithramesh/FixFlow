const User = require('../models/user.model');
const PlatformAdmin = require('../models/platformAdmin.model');
const TechnicianProfile = require('../models/technicianProfile.model');
const Membership = require('../models/membership.model');
const { AppError } = require('../utils/AppError');
const passwordUtils = require('../utils/password');
const { toSafeUser } = require('../utils/safeUser');
const { withTransaction } = require('../utils/withTransaction');
const organizationService = require('./organization.service');
const adminJoinRequestService = require('./adminJoinRequest.service');
const tokenService = require('./token.service');

function isDuplicateKeyError(error) {
  return Boolean(error && error.code === 11000);
}

function invalidCredentials() {
  return new AppError(401, 'UNAUTHENTICATED', 'Invalid email or password');
}

async function register(payload, requestId = null) {
  const { name, email, phone, password, onboardingPath = 'REPORTER' } = payload;

  // A Reporter always belongs to an organization. Routes enforce this via Zod;
  // keep a defensive guard so direct service calls cannot create an orphan User.
  if (onboardingPath === 'REPORTER' && !payload.organizationId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'organizationId is required', {
      organizationId: ['Required'],
    });
  }

  const existing = await User.findOne({ email }).select('_id');
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
  }
  if (phone) {
    const existingPhone = await User.findOne({ phone }).select('_id');
    if (existingPhone) {
      throw new AppError(409, 'CONFLICT', 'An account with this phone number already exists');
    }
  }

  const passwordHash = await passwordUtils.hashPassword(password);

  try {
    return await withTransaction(async (session) => {
      const [user] = await User.create(
        [
          {
            name,
            email,
            phone: phone ?? null,
            passwordHash,
          },
        ],
        { session },
      );

      let onboarding = { path: onboardingPath };

      if (onboardingPath === 'OWNER') {
        const createdOrg = await organizationService.createOrganizationInSession(
          payload.organization,
          user._id,
          requestId,
          session,
        );
        onboarding = { path: 'OWNER', ...createdOrg };
      } else if (onboardingPath === 'ADMIN') {
        const adminJoinRequest = await adminJoinRequestService.createAdminJoinRequestInSession(
          payload.organizationId,
          user._id,
          payload.reason,
          requestId,
          session,
        );
        onboarding = { path: 'ADMIN', adminJoinRequest };
      } else if (onboardingPath === 'REPORTER') {
        const joined = await organizationService.joinOrganizationInSession(
          payload.organizationId,
          { joinCode: payload.joinCode },
          user._id,
          requestId,
          session,
        );
        onboarding = { path: 'REPORTER', joined: true, ...joined };
      } else if (onboardingPath === 'TECHNICIAN') {
        const [profile] = await TechnicianProfile.create(
          [
            {
              userId: user._id,
              specializations: payload.specializations,
              skills: payload.skills ?? [],
              experienceYears: payload.experienceYears,
              description: payload.description,
              currentLocation: payload.currentLocation,
              serviceAreas: payload.serviceAreas,
              availability: 'AVAILABLE',
              verificationStatus: 'PENDING_VERIFICATION',
            },
          ],
          { session },
        );
        onboarding = { path: 'TECHNICIAN', technicianProfile: profile.toPublic() };
      }

      return {
        user: toSafeUser(user),
        onboarding,
      };
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      if (error?.keyPattern && Object.hasOwn(error.keyPattern, 'phone')) {
        throw new AppError(409, 'CONFLICT', 'An account with this phone number already exists');
      }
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

  const [platformAdmin, technicianProfile, memberships] = await Promise.all([
    PlatformAdmin.findOne({ userId, status: 'ACTIVE' }).select('_id').lean(),
    TechnicianProfile.findOne({ userId }).select('verificationStatus availability').lean(),
    Membership.find({ userId, status: 'ACTIVE' }).select('organizationId role').lean(),
  ]);

  return {
    user: toSafeUser(user),
    capabilities: {
      isPlatformAdmin: Boolean(platformAdmin),
      technicianProfile: technicianProfile
        ? {
            id: technicianProfile._id.toString(),
            verificationStatus: technicianProfile.verificationStatus,
            availability: technicianProfile.availability,
          }
        : null,
      memberships: memberships.map((membership) => ({
        organizationId: membership.organizationId.toString(),
        role: membership.role,
      })),
    },
  };
}

module.exports = { register, login, getCurrentUser };
