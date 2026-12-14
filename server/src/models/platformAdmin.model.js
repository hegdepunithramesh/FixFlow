const mongoose = require('mongoose');
const { PLATFORM_ADMIN_STATUSES } = require('../config/constants');

const platformAdminSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: PLATFORM_ADMIN_STATUSES,
      default: 'ACTIVE',
    },
    grantedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    grantedAt: { type: Date, default: Date.now },
    revokedAt: { type: Date, default: null },
    revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reason: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true },
);

platformAdminSchema.index({ userId: 1 }, { unique: true });
platformAdminSchema.index({ status: 1 });

platformAdminSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    status: this.status,
    grantedBy: this.grantedBy ? this.grantedBy.toString() : null,
    grantedAt: this.grantedAt,
    revokedAt: this.revokedAt,
    revokedBy: this.revokedBy ? this.revokedBy.toString() : null,
    reason: this.reason,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('PlatformAdmin', platformAdminSchema);
