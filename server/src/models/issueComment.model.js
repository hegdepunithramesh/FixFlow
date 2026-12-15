const mongoose = require('mongoose');

// Display-only snapshot of the author's role at comment time. It is never used
// for authorization decisions; access is always derived from the authenticated
// user, their active membership (or technician profile) and the issue assignment.
const COMMENT_AUTHOR_ROLES = Object.freeze(['OWNER', 'ADMIN', 'REPORTER', 'TECHNICIAN']);
const MAX_COMMENT_LENGTH = 2000;

const issueCommentSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    issueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorRole: { type: String, enum: COMMENT_AUTHOR_ROLES, required: true },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: MAX_COMMENT_LENGTH,
    },
    editedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

issueCommentSchema.index({ organizationId: 1, issueId: 1, createdAt: 1 });
issueCommentSchema.index({ issueId: 1, createdAt: 1 });
issueCommentSchema.index({ organizationId: 1, createdAt: 1 });

issueCommentSchema.methods.toPublic = function toPublic() {
  const author = this.populated('authorId') ? this.authorId : null;

  return {
    id: this._id.toString(),
    organizationId: this.organizationId.toString(),
    issueId: this.issueId.toString(),
    authorId: (author?._id ?? this.authorId).toString(),
    authorRole: this.authorRole,
    author: author ? { id: author._id.toString(), name: author.name } : null,
    content: this.content,
    editedAt: this.editedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('IssueComment', issueCommentSchema);
