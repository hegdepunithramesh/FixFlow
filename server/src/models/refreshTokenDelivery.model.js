const mongoose = require('mongoose');

const deliverySchema = new mongoose.Schema(
  {
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'RefreshToken', required: true },
    successorId: { type: mongoose.Schema.Types.ObjectId, ref: 'RefreshToken', required: true },
    familyId: { type: String, required: true },
    keyId: { type: String, required: true },
    iv: { type: String, required: true },
    authTag: { type: String, required: true },
    ciphertext: { type: String, required: true },
    finalizedAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    purgeAt: { type: Date, required: true },
  },
  { timestamps: true },
);

deliverySchema.index({ familyId: 1 });
deliverySchema.index({ parentId: 1 }, { unique: true });
deliverySchema.index({ successorId: 1 }, { unique: true });
deliverySchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RefreshTokenDelivery', deliverySchema);
