const mongoose = require('mongoose');

const userSchema =
  new mongoose.Schema({
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    password: {
      type: String,
      required: true,
      minlength: 8
    },
    tokenVersion: {
      type: Number,
      default: 0
    },
    refreshTokenHash: {
      type: String
    },
    refreshTokenExpiresAt: {
      type: Date
    },
    resetPasswordTokenHash: {
      type: String
    },
    resetPasswordExpiresAt: {
      type: Date
    },
    lastLoginAt: {
      type: Date
    },
    lastPasswordChangeAt: {
      type: Date
    }
  }, {
    timestamps: true
  });

userSchema.index({ email: 1 }, { unique: true });

module.exports = mongoose.model(
  'User',
  userSchema
);