require('dotenv').config();

const { parseEnv } = require('../src/config/env');
const { createLogger } = require('../src/config/logger');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const User = require('../src/models/user.model');
const Membership = require('../src/models/membership.model');
const Invitation = require('../src/models/invitation.model');
const Organization = require('../src/models/organization.model');
const TechnicianProfile = require('../src/models/technicianProfile.model');
const { E164_PHONE_REGEX } = require('../src/validations/common.schema');

async function auditLegacyData() {
  const [
    activeTechnicianMemberships,
    removedTechnicianMemberships,
    pendingTechnicianInvitations,
    totalTechnicianInvitations,
    organizationsMissingMetadata,
    existingTechnicianProfiles,
    usersWithPhone,
  ] = await Promise.all([
    Membership.collection.countDocuments({ role: 'TECHNICIAN', status: 'ACTIVE' }),
    Membership.collection.countDocuments({ role: 'TECHNICIAN', status: 'REMOVED' }),
    Invitation.collection.countDocuments({ intendedRole: 'TECHNICIAN', status: 'PENDING' }),
    Invitation.collection.countDocuments({ intendedRole: 'TECHNICIAN' }),
    Organization.collection.countDocuments({
      $or: [
        { visibility: { $exists: false } },
        { type: { $exists: false } },
        { joining: { $exists: false } },
      ],
    }),
    TechnicianProfile.collection.countDocuments({}),
    User.collection
      .find({ phone: { $type: 'string' } }, { projection: { _id: 1, phone: 1 } })
      .toArray(),
  ]);

  const phoneCounts = new Map();
  const invalidPhones = [];
  for (const user of usersWithPhone) {
    if (!E164_PHONE_REGEX.test(user.phone)) {
      invalidPhones.push(user._id.toString());
    }
    phoneCounts.set(user.phone, (phoneCounts.get(user.phone) || 0) + 1);
  }
  const duplicatePhoneCount = Array.from(phoneCounts.values()).filter((count) => count > 1).length;

  return {
    readOnly: true,
    auditedAt: new Date().toISOString(),
    legacyTechnicianMemberships: {
      active: activeTechnicianMemberships,
      removed: removedTechnicianMemberships,
      total: activeTechnicianMemberships + removedTechnicianMemberships,
    },
    legacyTechnicianInvitations: {
      pending: pendingTechnicianInvitations,
      total: totalTechnicianInvitations,
    },
    organizationsMissingMetadata,
    existingTechnicianProfiles,
    userPhoneConflicts: {
      invalidFormatCount: invalidPhones.length,
      duplicatePhoneCount,
    },
  };
}

async function main() {
  const env = parseEnv(process.env);
  const logger = createLogger(env);

  await connectDatabase(env, logger);
  try {
    const report = await auditLegacyData();
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await disconnectDatabase(logger);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Legacy data audit failed:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { auditLegacyData };
