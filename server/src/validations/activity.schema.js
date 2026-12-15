const { paginationSchema } = require('./common.schema');

/** Activity history is read-only, so only validated pagination is accepted. */
const listActivitiesQuerySchema = paginationSchema;

module.exports = { listActivitiesQuerySchema };
