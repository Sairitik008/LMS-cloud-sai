const express = require('express');
const router = express.Router();
const {
  getLeaderboard,
  getMyResults,
  submitResult,
  getResultById,
} = require('../controllers/resultController');
const { protect } = require('../middleware/authMiddleware');
const { assessmentSubmissionLimiter } = require('../middleware/rateLimitMiddleware');
const { validateBody, validateParams } = require('../middleware/validateMiddleware');
const { submitResultSchema, paramIdSchema } = require('../validators/schemas');

router.route('/leaderboard').get(getLeaderboard);
router.route('/me').get(protect, getMyResults);
// SEC-2.2 Fix: Apply dedicated assessmentSubmissionLimiter (max 30 submissions per 15 min)
router.route('/').post(protect, assessmentSubmissionLimiter, validateBody(submitResultSchema), submitResult);
router.route('/:id').get(protect, validateParams(paramIdSchema), getResultById);

module.exports = router;
