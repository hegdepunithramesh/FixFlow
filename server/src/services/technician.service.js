const TechnicianProfile = require('../models/technicianProfile.model');
const { AppError } = require('../utils/AppError');
const { withTransaction } = require('../utils/withTransaction');

function isDuplicateKeyError(error) {
  return Boolean(error?.code === 11000);
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toDirectoryEntry(profile) {
  return {
    id: profile._id.toString(),
    userId: profile.userId?._id ? profile.userId._id.toString() : profile.userId.toString(),
    user: profile.userId?._id
      ? {
          id: profile.userId._id.toString(),
          name: profile.userId.name,
        }
      : null,
    specializations: profile.specializations,
    skills: profile.skills,
    experienceYears: profile.experienceYears,
    description: profile.description,
    currentLocation: {
      city: profile.currentLocation?.city ?? '',
      state: profile.currentLocation?.state ?? '',
    },
    serviceAreas: profile.serviceAreas,
    availability: profile.availability,
  };
}

async function createProfile(userId, payload) {
  try {
    const profile = await TechnicianProfile.create({
      userId,
      specializations: payload.specializations,
      skills: payload.skills ?? [],
      experienceYears: payload.experienceYears,
      description: payload.description,
      currentLocation: payload.currentLocation,
      serviceAreas: payload.serviceAreas,
      availability: payload.availability ?? 'AVAILABLE',
      verificationStatus: 'PENDING_VERIFICATION',
    });
    return profile.toPublic();
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(409, 'CONFLICT', 'Technician profile already exists for this account');
    }
    throw error;
  }
}

async function getMyProfile(userId) {
  const profile = await TechnicianProfile.findOne({ userId });
  if (!profile) {
    throw new AppError(404, 'NOT_FOUND', 'Technician profile not found');
  }
  return profile.toPublic();
}

async function updateMyProfile(userId, changes) {
  const profile = await TechnicianProfile.findOne({ userId });
  if (!profile) {
    throw new AppError(404, 'NOT_FOUND', 'Technician profile not found');
  }

  for (const field of [
    'specializations',
    'skills',
    'experienceYears',
    'description',
    'currentLocation',
    'serviceAreas',
    'availability',
  ]) {
    if (changes[field] !== undefined) {
      profile[field] = changes[field];
    }
  }

  await profile.save();
  return profile.toPublic();
}

async function requestReverification(userId) {
  return withTransaction(async (session) => {
    const existing = await TechnicianProfile.findOne({ userId }).session(session);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Technician profile not found');
    }
    if (existing.verificationStatus !== 'SUSPENDED') {
      throw new AppError(
        409,
        'CONFLICT',
        'Only suspended technician profiles can request re-verification',
      );
    }

    const updated = await TechnicianProfile.findOneAndUpdate(
      { _id: existing._id, userId, verificationStatus: 'SUSPENDED' },
      {
        $set: {
          verificationStatus: 'PENDING_VERIFICATION',
        },
      },
      { returnDocument: 'after', session },
    );
    if (!updated) {
      throw new AppError(
        409,
        'CONFLICT',
        'Only suspended technician profiles can request re-verification',
      );
    }

    return updated.toPublic();
  });
}

async function listDirectory({
  specialization,
  serviceArea,
  city,
  state,
  q,
  page = 1,
  limit = 20,
} = {}) {
  const filter = {
    verificationStatus: 'VERIFIED',
    availability: 'AVAILABLE',
  };

  if (specialization) filter.specializations = specialization;
  if (serviceArea) filter.serviceAreas = new RegExp(escapeRegex(serviceArea), 'i');
  if (city) filter['currentLocation.city'] = new RegExp(`^${escapeRegex(city)}$`, 'i');
  if (state) filter['currentLocation.state'] = new RegExp(`^${escapeRegex(state)}$`, 'i');
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { description: pattern },
      { skills: pattern },
      { serviceAreas: pattern },
      { 'currentLocation.city': pattern },
    ];
  }

  const total = await TechnicianProfile.countDocuments(filter);
  const profiles = await TechnicianProfile.find(filter)
    .populate('userId', 'name')
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return {
    items: profiles.map(toDirectoryEntry),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

module.exports = {
  createProfile,
  getMyProfile,
  updateMyProfile,
  requestReverification,
  listDirectory,
};
