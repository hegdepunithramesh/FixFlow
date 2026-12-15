const activityService = require('../services/activity.service');

function requestContext(req) {
  return {
    organizationContext: req.organizationContext,
    technicianProfile: req.technicianProfile,
  };
}

function createActivityController() {
  return {
    async list(req, res) {
      const result = await activityService.listActivities(
        requestContext(req),
        req.parsed.params.issueId,
        req.user.id,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },
  };
}

module.exports = { createActivityController };
