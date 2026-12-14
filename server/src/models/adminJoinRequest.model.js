const mongoose = require('mongoose');
const { ADMIN_JOIN_REQUEST_STATUSES } = require('../config/constants');

const adminJoinRequestSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ADMIN_JOIN_REQUEST_STATUSES,
      default: 'PENDING',
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true },
);

adminJoinRequestSchema.index(
  { organizationId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'PENDING' },
  },
);
adminJoinRequestSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
adminJoinRequestSchema.index({ userId: 1, status: 1 });

adminJoinRequestSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    organizationId: this.organizationId.toString(),
    userId: this.userId.toString(),
    reason: this.reason,
    status: this.status,
    reviewedBy: this.reviewedBy ? this.reviewedBy.toString() : null,
    reviewedAt: this.reviewedAt,
    reviewNote: this.reviewNote,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('AdminJoinRequest', adminJoinRequestSchema);
