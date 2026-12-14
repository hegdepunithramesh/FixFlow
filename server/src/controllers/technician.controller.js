const technicianService = require('../services/technician.service');

function createTechnicianController() {
  return {
    async createProfile(req, res) {
      const profile = await technicianService.createProfile(req.user.id, req.parsed.body);
      return res.status(201).json({ success: true, data: { profile } });
    },

    async getMyProfile(req, res) {
      const profile = await technicianService.getMyProfile(req.user.id);
      return res.status(200).json({ success: true, data: { profile } });
    },

    async updateMyProfile(req, res) {
      const profile = await technicianService.updateMyProfile(req.user.id, req.parsed.body);
      return res.status(200).json({ success: true, data: { profile } });
    },

    async requestReverification(req, res) {
      const profile = await technicianService.requestReverification(req.user.id);
      return res.status(200).json({ success: true, data: { profile } });
    },

    async listDirectory(req, res) {
      const result = await technicianService.listDirectory(req.parsed.query);
      return res.status(200).json({ success: true, data: result });
    },
  };
}

module.exports = { createTechnicianController };
