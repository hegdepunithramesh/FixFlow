const mongoose = require('mongoose');
const { ACCOUNT_STATUSES } = require('../config/constants');
const { E164_PHONE_REGEX } = require('../validations/common.schema');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    phone: {
      type: String,
      trim: true,
      default: null,
      validate: {
        validator: (value) => value === null || value === undefined || E164_PHONE_REGEX.test(value),
        message: 'Phone number must be in E.164 format',
      },
    },
    passwordHash: { type: String, required: true, select: false },
    status: { type: String, enum: ACCOUNT_STATUSES, default: 'active' },
    tokenVersion: { type: Number, default: 0 },
    avatarUrl: { type: String, default: null },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { phone: 1 },
  {
    unique: true,
    partialFilterExpression: { phone: { $type: 'string' } },
  },
);
userSchema.index({ createdAt: 1 });

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    phone: this.phone ?? null,
    status: this.status,
    avatarUrl: this.avatarUrl,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('User', userSchema);
