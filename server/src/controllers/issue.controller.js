const issueService = require('../services/issue.service');

function createIssueController() {
  return {
    async create(req, res) {
      const result = await issueService.createIssue(
        req.organizationContext,
        req.parsed.body,
        req.user.id,
      );
      return res.status(201).json({ success: true, data: { issue: result } });
    },

    async list(req, res) {
      const result = await issueService.listIssues(
        req.organizationContext,
        req.user.id,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async get(req, res) {
      const issue = await issueService.getIssue(
        req.organizationContext,
        req.parsed.params.issueId,
        req.user.id,
      );
      return res.status(200).json({ success: true, data: { issue } });
    },

    async update(req, res) {
      const issue = await issueService.updateIssue(
        req.organizationContext,
        req.parsed.params.issueId,
        req.parsed.body,
      );
      return res.status(200).json({ success: true, data: { issue } });
    },

    async assign(req, res) {
      const issue = await issueService.assignTechnician(
        req.organizationContext,
        req.parsed.params.issueId,
        req.parsed.body.technicianId,
        req.user.id,
      );
      return res.status(200).json({ success: true, data: { issue } });
    },

    async changeStatus(req, res) {
      const issue = await issueService.changeStatus(
        req.organizationContext,
        req.parsed.params.issueId,
        req.parsed.body.status,
        req.user.id,
        req.parsed.body.reason,
      );
      return res.status(200).json({ success: true, data: { issue } });
    },

    async remove(req, res) {
      const issue = await issueService.softDeleteIssue(
        req.organizationContext,
        req.parsed.params.issueId,
        req.user.id,
      );
      return res.status(200).json({ success: true, data: { issue } });
    },

    async recycleBin(req, res) {
      const result = await issueService.listDeletedIssues(
        req.organizationContext,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async restore(req, res) {
      const issue = await issueService.restoreIssue(
        req.organizationContext,
        req.parsed.params.issueId,
        req.user.id,
      );
      return res.status(200).json({ success: true, data: { issue } });
    },

    async permanentDelete(req, res) {
      const result = await issueService.permanentlyDeleteIssue(
        req.organizationContext,
        req.parsed.params.issueId,
        req.user.id,
      );
      return res.status(200).json({ success: true, data: { issue: result } });
    },
  };
}

module.exports = { createIssueController };
