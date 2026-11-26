const express = require('express');
const router = express.Router();
const {
  getLeaderboard,
  getMyResults,
  submitResult,
  getResultById,
} = require('../controllers/resultController');
const { protect } = require('../middleware/authMiddleware');
const { validateBody, validateParams } = require('../middleware/validateMiddleware');
const { submitResultSchema, paramIdSchema } = require('../validators/schemas');

router.route('/leaderboard').get(getLeaderboard);
router.route('/me').get(protect, getMyResults);
// SECURITY-ISSUE(2.2): Unthrottled Assessment Result Submission Endpoint
// POST /api/results relies only on the global authenticated user limit (1200 req/15m).
// A student or automated script can rapidly submit thousands of simulated results, flooding
// the MongoDB Result collection and manipulating leaderboard aggregations.
// Remediation: Apply a dedicated rate limiter (e.g. max 20 submissions per 15 minutes per user).
router.route('/').post(protect, validateBody(submitResultSchema), submitResult);
router.route('/:id').get(protect, validateParams(paramIdSchema), getResultById);

module.exports = router;
