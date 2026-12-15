const { z } = require('zod');
const { objectIdSchema, paginationSchema } = require('./common.schema');

// Minimum 1 after trimming, so whitespace-only comments are rejected.
const contentSchema = z
  .string()
  .trim()
  .min(1, 'Comment cannot be empty')
  .max(2000, 'Comment must be at most 2000 characters');

const createCommentSchema = z.strictObject({ content: contentSchema });
const updateCommentSchema = z.strictObject({ content: contentSchema });

const listCommentsQuerySchema = paginationSchema;

const technicianIssueCommentParamsSchema = z.object({
  issueId: objectIdSchema,
  commentId: objectIdSchema,
});

const orgIssueCommentParamsSchema = z.object({
  organizationId: objectIdSchema,
  issueId: objectIdSchema,
  commentId: objectIdSchema,
});

module.exports = {
  contentSchema,
  createCommentSchema,
  updateCommentSchema,
  listCommentsQuerySchema,
  technicianIssueCommentParamsSchema,
  orgIssueCommentParamsSchema,
};
