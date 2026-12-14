const invitationService = require('../services/invitation.service');

function createInvitationController({ env }) {
  return {
    async create(req, res) {
      const result = await invitationService.createInvitation(
        req.organizationContext,
        req.parsed.body,
        req.user.id,
        req.id,
      );

      const data = { invitation: result.invitation };
      if (env.NODE_ENV !== 'production') {
        data.token = result.token;
      }

      return res.status(201).json({ success: true, data });
    },

    async list(req, res) {
      const result = await invitationService.listInvitations(
        req.organizationContext,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async revoke(req, res) {
      const invitation = await invitationService.revokeInvitation(
        req.organizationContext,
        req.parsed.params.invitationId,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: { invitation } });
    },

    async accept(req, res) {
      const result = await invitationService.acceptInvitation(
        req.parsed.body.token,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async reject(req, res) {
      const invitation = await invitationService.rejectInvitation(
        req.parsed.body.token,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: { invitation } });
    },
  };
}

module.exports = { createInvitationController };
