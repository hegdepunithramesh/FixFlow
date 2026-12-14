const mongoose = require('mongoose');
const {
  TECHNICIAN_SPECIALIZATIONS,
  TECHNICIAN_VERIFICATION_STATUSES,
  TECHNICIAN_AVAILABILITIES,
} = require('../config/constants');

const locationSchema = new mongoose.Schema(
  {
    city: { type: String, trim: true, maxlength: 100, default: '' },
    state: { type: String, trim: true, maxlength: 100, default: '' },
    pinCode: { type: String, trim: true, maxlength: 20, default: '' },
  },
  { _id: false },
);

const technicianProfileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    specializations: [{ type: String, enum: TECHNICIAN_SPECIALIZATIONS }],
    skills: [{ type: String, trim: true, maxlength: 80 }],
    experienceYears: { type: Number, min: 0, max: 70, default: 0 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    currentLocation: { type: locationSchema, default: () => ({}) },
    serviceAreas: [{ type: String, trim: true, maxlength: 120 }],
    availability: {
      type: String,
      enum: TECHNICIAN_AVAILABILITIES,
      default: 'AVAILABLE',
    },
    verificationStatus: {
      type: String,
      enum: TECHNICIAN_VERIFICATION_STATUSES,
      default: 'PENDING_VERIFICATION',
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
    suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    suspendedAt: { type: Date, default: null },
    suspensionReason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true },
);

technicianProfileSchema.index({ userId: 1 }, { unique: true });
technicianProfileSchema.index({ verificationStatus: 1, availability: 1 });
technicianProfileSchema.index({ specializations: 1 });
technicianProfileSchema.index({ serviceAreas: 1 });

technicianProfileSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    specializations: this.specializations,
    skills: this.skills,
    experienceYears: this.experienceYears,
    description: this.description,
    currentLocation: this.currentLocation,
    serviceAreas: this.serviceAreas,
    availability: this.availability,
    verificationStatus: this.verificationStatus,
    verifiedBy: this.verifiedBy ? this.verifiedBy.toString() : null,
    verifiedAt: this.verifiedAt,
    suspendedBy: this.suspendedBy ? this.suspendedBy.toString() : null,
    suspendedAt: this.suspendedAt,
    suspensionReason: this.suspensionReason,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('TechnicianProfile', technicianProfileSchema);
