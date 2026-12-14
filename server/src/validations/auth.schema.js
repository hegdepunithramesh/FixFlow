const { z } = require('zod');
const {
  ORGANIZATION_TYPES,
  ORGANIZATION_VISIBILITIES,
  TECHNICIAN_SPECIALIZATIONS,
} = require('../config/constants');
const { objectIdSchema, phoneSchema } = require('./common.schema');
const { validateJoiningPolicy } = require('./organization.schema');

const emailSchema = z.string().trim().toLowerCase().email('Invalid email').max(254);
const passwordSchema = z.string().min(8).max(128);
const nameSchema = z.string().trim().min(2).max(100);

const ownerRegisterSchema = z
  .strictObject({
    onboardingPath: z.literal('OWNER'),
    name: nameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    organization: z.strictObject({
      name: z.string().trim().min(2).max(120),
      type: z.enum(ORGANIZATION_TYPES),
      description: z.string().trim().max(500).optional(),
      address: z.string().trim().min(2).max(240),
      city: z.string().trim().min(2).max(100),
      state: z.string().trim().min(2).max(100),
      pinCode: z.string().trim().min(3).max(20),
      visibility: z.enum(ORGANIZATION_VISIBILITIES).optional(),
      joining: z
        .strictObject({
          directJoiningEnabled: z.boolean().default(false),
          requireJoinCode: z.boolean().default(false),
        })
        .optional(),
    }),
  })
  .superRefine((value, ctx) => {
    const visibility = value.organization.visibility ?? 'PRIVATE';
    const directJoiningEnabled = value.organization.joining?.directJoiningEnabled ?? false;
    const requireJoinCode = value.organization.joining?.requireJoinCode ?? false;
    validateJoiningPolicy(visibility, directJoiningEnabled, requireJoinCode, ctx);
  });

const adminRegisterSchema = z.strictObject({
  onboardingPath: z.literal('ADMIN'),
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  organizationId: objectIdSchema,
  reason: z.string().trim().max(500).optional().default(''),
});

const reporterRegisterSchema = z.strictObject({
  onboardingPath: z.literal('REPORTER'),
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: passwordSchema,
  organizationId: objectIdSchema,
  joinCode: z.string().trim().min(4).max(32).optional(),
});

const technicianRegisterSchema = z.strictObject({
  onboardingPath: z.literal('TECHNICIAN'),
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  specializations: z.array(z.enum(TECHNICIAN_SPECIALIZATIONS)).min(1).max(8),
  skills: z.array(z.string().trim().min(1).max(80)).max(20).optional().default([]),
  experienceYears: z.coerce.number().int().min(0).max(70),
  description: z.string().trim().min(10).max(1000),
  currentLocation: z.strictObject({
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    pinCode: z.string().trim().min(3).max(20),
  }),
  serviceAreas: z.array(z.string().trim().min(2).max(120)).min(1).max(20),
});

const registerSchema = z.preprocess(
  (value) => {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !('onboardingPath' in value)
    ) {
      return { onboardingPath: 'REPORTER', ...value };
    }
    return value;
  },
  z.discriminatedUnion('onboardingPath', [
    ownerRegisterSchema,
    adminRegisterSchema,
    reporterRegisterSchema,
    technicianRegisterSchema,
  ]),
);

const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

module.exports = { registerSchema, loginSchema };
