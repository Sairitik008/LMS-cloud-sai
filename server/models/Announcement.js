const mongoose = require('mongoose');

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    message: { type: String, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

announcementSchema.index({ createdAt: -1 });

// Native MongoDB TTL Index: Auto-evicts platform announcements older than 14 days (ADR-005)
// Keeps database storage usage low and bounded on MongoDB Atlas M0
const ANNOUNCEMENT_TTL_SECONDS = parseInt(process.env.ANNOUNCEMENT_TTL_SECONDS, 10) || 14 * 24 * 60 * 60; // 14 days
announcementSchema.index({ createdAt: 1 }, { expireAfterSeconds: ANNOUNCEMENT_TTL_SECONDS });

module.exports = mongoose.model('Announcement', announcementSchema);
