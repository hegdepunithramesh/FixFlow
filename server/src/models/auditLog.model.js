const mongoose = require('mongoose');
const { AUDIT_ACTIONS, AUDIT_TARGET_TYPES } = require('../config/constants');

function rejectMutation() {
  throw new Error('AuditLog records are append-only');
}

const auditLogSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, enum: AUDIT_ACTIONS, required: true, trim: true },
    targetType: { type: String, enum: AUDIT_TARGET_TYPES, required: true, trim: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    metadata: { type: Object, default: () => ({}) },
    requestId: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.pre('save', function checkNew() {
  if (!this.isNew) rejectMutation();
});
auditLogSchema.pre(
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

auditLogSchema.index({ organizationId: 1, createdAt: 1 });
auditLogSchema.index({ actorId: 1, createdAt: 1 });
auditLogSchema.index({ action: 1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
