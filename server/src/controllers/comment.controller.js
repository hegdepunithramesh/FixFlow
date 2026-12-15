const commentService = require('../services/comment.service');

function requestContext(req) {
  return {
    organizationContext: req.organizationContext,
    technicianProfile: req.technicianProfile,
  };
}

function createCommentController() {
  return {
    async list(req, res) {
      const result = await commentService.listComments(
        requestContext(req),
        req.parsed.params.issueId,
        req.user.id,
        req.parsed.query,
      );
      return res.status(200).json({ success: true, data: result });
    },

    async create(req, res) {
      const comment = await commentService.createComment(
        requestContext(req),
        req.parsed.params.issueId,
        req.user.id,
        req.parsed.body.content,
      );
      return res.status(201).json({ success: true, data: { comment } });
    },

    async update(req, res) {
      const comment = await commentService.updateComment(
        requestContext(req),
        req.parsed.params.issueId,
        req.parsed.params.commentId,
        req.user.id,
        req.parsed.body.content,
      );
      return res.status(200).json({ success: true, data: { comment } });
    },

    async remove(req, res) {
      const comment = await commentService.deleteComment(
        requestContext(req),
        req.parsed.params.issueId,
        req.parsed.params.commentId,
        req.user.id,
      );
      return res.status(200).json({ success: true, data: { comment } });
    },
  };
}

module.exports = { createCommentController };
