const { z } = require('zod');
const { ISSUE_STATUSES, ISSUE_PRIORITIES, ISSUE_CATEGORIES } = require('../config/constants');
const { objectIdSchema, paginationSchema } = require('./common.schema');

const titleSchema = z.string().trim().min(3).max(160);
const descriptionSchema = z.string().trim().min(10).max(5000);
const dueDateSchema = z.string().datetime('Invalid due date');

const createIssueSchema = z.strictObject({
  title: titleSchema,
  description: descriptionSchema,
  category: z.enum(ISSUE_CATEGORIES),
  priority: z.enum(ISSUE_PRIORITIES).optional(),
  dueDate: dueDateSchema.optional(),
  location: z.string().trim().max(240).optional(),
});

const updateIssueSchema = z
  .strictObject({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
    priority: z.enum(ISSUE_PRIORITIES).optional(),
    dueDate: dueDateSchema.nullable().optional(),
    location: z.string().trim().max(240).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

const assignIssueSchema = z.strictObject({
  technicianId: objectIdSchema,
});

const changeStatusSchema = z.strictObject({
  status: z.enum(ISSUE_STATUSES),
  reason: z.string().trim().max(500).optional().default(''),
});

const listIssuesQuerySchema = paginationSchema.extend({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(ISSUE_STATUSES).optional(),
  category: z.enum(ISSUE_CATEGORIES).optional(),
  priority: z.enum(ISSUE_PRIORITIES).optional(),
  assignedTechnicianId: objectIdSchema.optional(),
  unassigned: z.enum(['true', 'false']).optional(),
});

const technicianListIssuesQuerySchema = paginationSchema.extend({
  status: z.enum(ISSUE_STATUSES).optional(),
});

/** Recycle Bin listing is read-only and only accepts validated pagination. */
const listRecycleBinQuerySchema = paginationSchema;

/** Assigned technicians may only mark an in-progress assigned issue RESOLVED. */
const technicianChangeStatusSchema = z.strictObject({
  status: z.literal('RESOLVED'),
});

const organizationIdParamSchema = z.object({ organizationId: objectIdSchema });
const issueIdParamSchema = z.object({ issueId: objectIdSchema });
const orgIssueParamsSchema = z.object({
  organizationId: objectIdSchema,
  issueId: objectIdSchema,
});

module.exports = {
  createIssueSchema,
  updateIssueSchema,
  assignIssueSchema,
  changeStatusSchema,
  listIssuesQuerySchema,
  technicianListIssuesQuerySchema,
  listRecycleBinQuerySchema,
  technicianChangeStatusSchema,
  organizationIdParamSchema,
  issueIdParamSchema,
  orgIssueParamsSchema,
};
