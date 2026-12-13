const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    familyId: { type: String, required: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'RefreshToken', default: null },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'RefreshToken', default: null },
    rotatedAt: { type: Date, default: null },
    rotationLeaseId: { type: String, default: null },
    rotationLeaseAt: { type: Date, default: null },
    rotationContext: {
      ipHash: { type: String, default: null },
      userAgentHash: { type: String, default: null },
    },
    purgeAt: { type: Date, required: true },
  },
  { timestamps: true },
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ familyId: 1 });
refreshTokenSchema.index({ userId: 1, familyId: 1 });
refreshTokenSchema.index({ userId: 1 });
refreshTokenSchema.index({ expiresAt: 1 });
refreshTokenSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
refreshTokenSchema.index(
  { parentId: 1 },
  {
    unique: true,
    partialFilterExpression: { parentId: { $type: 'objectId' } },
  },
);

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);
