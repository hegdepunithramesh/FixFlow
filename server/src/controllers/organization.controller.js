const organizationService = require('../services/organization.service');

function createOrganizationController() {
  return {
    async create(req, res) {
      const result = await organizationService.createOrganization(
        req.parsed.body,
        req.user.id,
        req.id,
      );
      return res.status(201).json({ success: true, data: result });
    },

    async list(req, res) {
      const result = await organizationService.listOrganizations(req.user.id, req.parsed.query);
      return res.status(200).json({ success: true, data: result });
    },

    async discover(req, res) {
      const result = await organizationService.discoverPublicOrganizations(req.parsed.query);
      return res.status(200).json({ success: true, data: result });
    },

    async get(req, res) {
      const organization = organizationService.getOrganization(req.organizationContext);
      return res.status(200).json({ success: true, data: { organization } });
    },

    async update(req, res) {
      const organization = await organizationService.updateOrganization(
        req.organizationContext,
        req.parsed.body,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: { organization } });
    },

    async updateJoiningSettings(req, res) {
      const result = await organizationService.updateJoiningSettings(
        req.organizationContext,
        req.parsed.body,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async rotateJoinCode(req, res) {
      const result = await organizationService.rotateJoinCode(
        req.organizationContext,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async join(req, res) {
      const result = await organizationService.joinOrganization(
        req.parsed.params.organizationId,
        req.parsed.body,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async listAuditLogs(req, res) {
      const result = await organizationService.listAuditLogs(
        req.organizationContext,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async archive(req, res) {
      const organization = await organizationService.archiveOrganization(
        req.organizationContext,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: { organization } });
    },
  };
}

module.exports = { createOrganizationController };
