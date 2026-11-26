const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please add a name'],
    },
    email: {
      type: String,
      required: [true, 'Please add an email'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: [true, 'Please add a password'],
      minlength: 6,
    },
    role: {
      type: String,
      enum: ['admin', 'student'],
      default: 'student',
    },
    avatar: {
      type: String,
      default: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Felix',
    },
    bio: {
      type: String,
      default: '',
    },
    educationalBackground: {
      type: String,
      default: '',
    },
    skills: {
      type: [String],
      default: [],
    },
    hobbies: {
      type: [String],
      default: [],
    },
    socialLinks: {
      github: { type: String, default: '' },
      hackerrank: { type: String, default: '' },
      linkedin: { type: String, default: '' },
    },
    isPermanent: {
      type: Boolean,
      default: false,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Native MongoDB TTL Index: Auto-evicts inactive guest/demo student accounts after their designated expiry date
// Core accounts (admins & benchmark seed accounts) have expiresAt: null and are NEVER deleted by MongoDB
userSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Encrypt password using bcrypt and record password update timestamp
userSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return;
  }

  // Record password change timestamp if user is updating an existing password (not initial registration)
  if (!this.isNew) {
    this.passwordChangedAt = new Date(Date.now() - 1000); // 1s offset ensures tokens issued before this are invalidated
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Check if password was changed after a JWT token was issued (Token Revocation Guard)
userSchema.methods.changedPasswordAfter = function (JWTTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return JWTTimestamp < changedTimestamp;
  }
  return false;
};

// Match user entered password to hashed password in database
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', userSchema);
module.exports = User;
