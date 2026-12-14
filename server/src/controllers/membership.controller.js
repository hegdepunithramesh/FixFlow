const membershipService = require('../services/membership.service');

function createMembershipController() {
  return {
    async list(req, res) {
      const result = await membershipService.listActiveMembers(
        req.organizationContext,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async changeRole(req, res) {
      const membership = await membershipService.changeRole(
        req.organizationContext,
        req.parsed.params.userId,
        req.parsed.body.role,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: { membership } });
    },

    async remove(req, res) {
      const membership = await membershipService.removeMember(
        req.organizationContext,
        req.parsed.params.userId,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: { membership } });
    },

    async transfer(req, res) {
      const result = await membershipService.transferOwnership(
        req.organizationContext,
        req.parsed.body.newOwnerUserId,
        req.user.id,
        req.id,
      );
      return res.status(200).json({ success: true, data: result });
    },
  };
}

module.exports = { createMembershipController };
