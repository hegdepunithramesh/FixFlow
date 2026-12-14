const issueService = require('../services/issue.service');

function createTechnicianIssueController() {
  return {
    async list(req, res) {
      const result = await issueService.listAssignedIssues(
        req.technicianProfile._id,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async get(req, res) {
      const issue = await issueService.getAssignedIssue(
        req.technicianProfile._id,
        req.parsed.params.issueId,
      );
      return res.status(200).json({ success: true, data: { issue } });
    },

    async changeStatus(req, res) {
      const issue = await issueService.changeAssignedIssueStatus(
        req.technicianProfile._id,
        req.parsed.params.issueId,
        req.user.id,
      );
      return res.status(200).json({ success: true, data: { issue } });
    },
  };
}

module.exports = { createTechnicianIssueController };
