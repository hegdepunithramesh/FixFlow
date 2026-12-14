const { z } = require('zod');
const { TECHNICIAN_SPECIALIZATIONS, TECHNICIAN_AVAILABILITIES } = require('../config/constants');
const { paginationSchema } = require('./common.schema');

const locationSchema = z.strictObject({
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pinCode: z.string().trim().min(3).max(20),
});

const createTechnicianProfileSchema = z.strictObject({
  specializations: z.array(z.enum(TECHNICIAN_SPECIALIZATIONS)).min(1).max(8),
  skills: z.array(z.string().trim().min(1).max(80)).max(20).optional().default([]),
  experienceYears: z.coerce.number().int().min(0).max(70),
  description: z.string().trim().min(10).max(1000),
  currentLocation: locationSchema,
  serviceAreas: z.array(z.string().trim().min(2).max(120)).min(1).max(20),
  availability: z.enum(TECHNICIAN_AVAILABILITIES).optional().default('AVAILABLE'),
});

const updateTechnicianProfileSchema = z
  .strictObject({
    specializations: z.array(z.enum(TECHNICIAN_SPECIALIZATIONS)).min(1).max(8).optional(),
    skills: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    experienceYears: z.coerce.number().int().min(0).max(70).optional(),
    description: z.string().trim().min(10).max(1000).optional(),
    currentLocation: locationSchema.optional(),
    serviceAreas: z.array(z.string().trim().min(2).max(120)).min(1).max(20).optional(),
    availability: z.enum(TECHNICIAN_AVAILABILITIES).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

const directoryQuerySchema = paginationSchema.extend({
  specialization: z.enum(TECHNICIAN_SPECIALIZATIONS).optional(),
  serviceArea: z.string().trim().min(1).max(120).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  state: z.string().trim().min(1).max(100).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

module.exports = {
  createTechnicianProfileSchema,
  updateTechnicianProfileSchema,
  directoryQuerySchema,
};
