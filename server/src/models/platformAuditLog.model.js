const mongoose = require('mongoose');
const { PLATFORM_AUDIT_ACTIONS, PLATFORM_AUDIT_TARGET_TYPES } = require('../config/constants');

function rejectMutation() {
  throw new Error('PlatformAuditLog records are append-only');
}

const platformAuditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, enum: PLATFORM_AUDIT_ACTIONS, required: true, trim: true },
    targetType: { type: String, enum: PLATFORM_AUDIT_TARGET_TYPES, required: true, trim: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    metadata: { type: Object, default: () => ({}) },
    requestId: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

platformAuditLogSchema.pre('save', function checkNew() {
  if (!this.isNew) rejectMutation();
});
platformAuditLogSchema.pre(
  [
    'findOneAndUpdate',
    'updateOne',
    'updateMany',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
    'bulkWrite',
  ],
  rejectMutation,
);

platformAuditLogSchema.index({ actorId: 1, createdAt: -1 });
platformAuditLogSchema.index({ action: 1, createdAt: -1 });
platformAuditLogSchema.index({ targetType: 1, targetId: 1 });

module.exports = mongoose.model('PlatformAuditLog', platformAuditLogSchema);
