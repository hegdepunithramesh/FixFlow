const platformAdminService = require('../services/platformAdmin.service');

function createPlatformAdminController() {
  return {
    async listTechnicians(req, res) {
      const result = await platformAdminService.listTechnicians(req.parsed.query);
      return res.status(200).json({ success: true, data: result });
    },

    async getTechnician(req, res) {
      const technician = await platformAdminService.getTechnician(req.parsed.params.technicianId);
      return res.status(200).json({ success: true, data: { technician } });
    },

    async verifyTechnician(req, res) {
      const technician = await platformAdminService.verifyTechnician(
        req.parsed.params.technicianId,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: { technician } });
    },

    async suspendTechnician(req, res) {
      const technician = await platformAdminService.suspendTechnician(
        req.parsed.params.technicianId,
        req.user.id,
        req.parsed.body,
        req.id,
      );
      return res.status(200).json({ success: true, data: { technician } });
    },

    async getStats(_req, res) {
      const stats = await platformAdminService.getPlatformStats();
      return res.status(200).json({ success: true, data: { stats } });
    },

    async listAuditLogs(req, res) {
      const result = await platformAdminService.listPlatformAuditLogs(req.parsed.query);
      return res.status(200).json({ success: true, data: result });
    },
  };
}

module.exports = { createPlatformAdminController };
