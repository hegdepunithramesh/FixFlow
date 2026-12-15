const mongoose = require('mongoose');
const {
  ORGANIZATION_STATUSES,
  ORGANIZATION_TYPES,
  ORGANIZATION_VISIBILITIES,
} = require('../config/constants');

const joiningSchema = new mongoose.Schema(
  {
    directJoiningEnabled: { type: Boolean, default: false },
    requireJoinCode: { type: Boolean, default: false },
    joinCodeHash: { type: String, default: null, select: false },
    joinCodeRotatedAt: { type: Date, default: null },
  },
  { _id: false },
);

const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, lowercase: true, trim: true, immutable: true },
    type: { type: String, enum: ORGANIZATION_TYPES, default: 'other' },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    address: { type: String, default: '', trim: true, maxlength: 240 },
    city: { type: String, default: '', trim: true, maxlength: 100 },
    state: { type: String, default: '', trim: true, maxlength: 100 },
    pinCode: { type: String, default: '', trim: true, maxlength: 20 },
    visibility: {
      type: String,
      enum: ORGANIZATION_VISIBILITIES,
      default: 'PRIVATE',
    },
    joining: { type: joiningSchema, default: () => ({}) },
    status: {
      type: String,
      enum: ORGANIZATION_STATUSES,
      default: 'ACTIVE',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Monotonic per-organization issue number source. Numbers are never reused,
    // even after an issue is permanently deleted. Never exposed by toPublic().
    issueCounter: { type: Number, default: 0 },
    // Internal transfer coordination fields; never exposed by toPublic().
    transferLockId: { type: String, default: null },
    transferLockAt: { type: Date, default: null },
  },
  { timestamps: true },
);

organizationSchema.index({ slug: 1 }, { unique: true });
organizationSchema.index({ status: 1 });
organizationSchema.index({ createdBy: 1 });
organizationSchema.index({ visibility: 1, status: 1 });
organizationSchema.index({ city: 1, state: 1, visibility: 1 });

organizationSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    name: this.name,
    slug: this.slug,
    type: this.type,
    description: this.description,
    address: this.address,
    city: this.city,
    state: this.state,
    pinCode: this.pinCode,
    visibility: this.visibility,
    joining: {
      directJoiningEnabled: Boolean(this.joining?.directJoiningEnabled),
      requireJoinCode: Boolean(this.joining?.requireJoinCode),
      joinCodeRotatedAt: this.joining?.joinCodeRotatedAt ?? null,
    },
    status: this.status,
    createdBy: this.createdBy.toString(),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('Organization', organizationSchema);
