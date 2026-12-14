const { z } = require('zod');
const {
  TECHNICIAN_VERIFICATION_STATUSES,
  TECHNICIAN_SPECIALIZATIONS,
  TECHNICIAN_AVAILABILITIES,
} = require('../config/constants');
const { objectIdSchema, paginationSchema } = require('./common.schema');

const technicianIdParamSchema = z.object({ technicianId: objectIdSchema });

const listTechniciansQuerySchema = paginationSchema.extend({
  verificationStatus: z.enum(TECHNICIAN_VERIFICATION_STATUSES).optional(),
  specialization: z.enum(TECHNICIAN_SPECIALIZATIONS).optional(),
  availability: z.enum(TECHNICIAN_AVAILABILITIES).optional(),
});

const suspendTechnicianSchema = z.strictObject({
  reason: z.string().trim().min(3).max(500),
});

module.exports = {
  technicianIdParamSchema,
  listTechniciansQuerySchema,
  suspendTechnicianSchema,
};
