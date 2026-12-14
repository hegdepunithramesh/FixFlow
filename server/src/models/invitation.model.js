const mongoose = require('mongoose');
const { INVITATION_STATUSES, INVITABLE_ROLES } = require('../config/constants');

const invitationSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    invitedEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    intendedRole: { type: String, enum: INVITABLE_ROLES, required: true },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: 'PENDING',
    },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
    acceptedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

invitationSchema.index({ tokenHash: 1 }, { unique: true });
invitationSchema.index(
  { organizationId: 1, invitedEmail: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'PENDING' },
  },
);
invitationSchema.index({ organizationId: 1, status: 1, createdAt: 1 });
invitationSchema.index({ expiresAt: 1 });

invitationSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    organizationId: this.organizationId.toString(),
    invitedEmail: this.invitedEmail,
    invitedBy: this.invitedBy.toString(),
    intendedRole: this.intendedRole,
    status: this.status,
    expiresAt: this.expiresAt,
    acceptedAt: this.acceptedAt,
    acceptedBy: this.acceptedBy ? this.acceptedBy.toString() : null,
    rejectedAt: this.rejectedAt,
    revokedAt: this.revokedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('Invitation', invitationSchema);
