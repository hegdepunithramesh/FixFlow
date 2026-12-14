const adminJoinRequestService = require('../services/adminJoinRequest.service');

function createAdminJoinRequestController() {
  return {
    async create(req, res) {
      const requestRecord = await adminJoinRequestService.createAdminJoinRequest(
        req.parsed.params.organizationId,
        req.user.id,
        req.parsed.body,
        req.id,
      );
      return res.status(201).json({ success: true, data: { request: requestRecord } });
    },

    async listForOrganization(req, res) {
      const result = await adminJoinRequestService.listOrganizationAdminRequests(
        req.organizationContext,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async listMine(req, res) {
      const result = await adminJoinRequestService.listMyAdminJoinRequests(
        req.user.id,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async approve(req, res) {
      const result = await adminJoinRequestService.approveAdminJoinRequest(
        req.organizationContext,
        req.parsed.params.requestId,
        req.user.id,
        req.parsed.body,
        req.id,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async reject(req, res) {
      const requestRecord = await adminJoinRequestService.rejectAdminJoinRequest(
        req.organizationContext,
        req.parsed.params.requestId,
        req.user.id,
        req.parsed.body,
        req.id,
      );
      return res.status(200).json({ success: true, data: { request: requestRecord } });
    },

    async cancel(req, res) {
      const requestRecord = await adminJoinRequestService.cancelAdminJoinRequest(
        req.parsed.params.requestId,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: { request: requestRecord } });
    },
  };
}

module.exports = { createAdminJoinRequestController };
