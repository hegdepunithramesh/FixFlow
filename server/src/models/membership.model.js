const mongoose = require('mongoose');
const { ROLES, MEMBERSHIP_STATUSES } = require('../config/constants');

const membershipSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ROLES, required: true },
    status: {
      type: String,
      enum: MEMBERSHIP_STATUSES,
      default: 'ACTIVE',
    },
    joinedAt: { type: Date, default: Date.now },
    removedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

membershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ organizationId: 1, role: 1, status: 1 });
membershipSchema.index({ userId: 1, status: 1 });
membershipSchema.index(
  { organizationId: 1 },
  {
    unique: true,
    partialFilterExpression: { role: 'OWNER', status: 'ACTIVE' },
  },
);

membershipSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    organizationId: this.organizationId.toString(),
    userId: this.userId.toString(),
    role: this.role,
    status: this.status,
    joinedAt: this.joinedAt,
    removedAt: this.removedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('Membership', membershipSchema);
