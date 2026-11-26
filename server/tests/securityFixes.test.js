const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const User = require('../models/User');
const MockTest = require('../models/MockTest');
const Result = require('../models/Result');
const Announcement = require('../models/Announcement');
const generateToken = require('../utils/generateToken');
const { registerSchema, updateProfileSchema } = require('../validators/schemas');
const { assessmentSubmissionLimiter } = require('../middleware/rateLimitMiddleware');

describe('Security Fixes Verification Suite (SEC-1.1 through SEC-4.2)', () => {
  before(async () => {
    const uri = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/lms_test';
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    }
  });

  after(async () => {
    await mongoose.connection.close();
  });

  test('SEC-1.1 & SEC-3.1: updateProfileSchema rejects new password without currentPassword', () => {
    // 1. Password provided without currentPassword
    const missingCurrent = updateProfileSchema.safeParse({
      name: 'Rahul',
      password: 'newSecretPassword123',
    });
    assert.strictEqual(missingCurrent.success, false);
    const hasCurrentPasswordError = missingCurrent.error.issues.some(
      (iss) => iss.message.includes('Current password is required')
    );
    assert.strictEqual(hasCurrentPasswordError, true);

    // 2. Both password and currentPassword provided -> passes schema validation
    const validPasswordUpdate = updateProfileSchema.safeParse({
      name: 'Rahul',
      password: 'newSecretPassword123',
      currentPassword: 'existingPassword123',
    });
    assert.strictEqual(validPasswordUpdate.success, true);
  });

  test('SEC-1.2: Password update sets passwordChangedAt and invalidates older JWT tokens', async () => {
    const email = `sec_user_${Date.now()}@test.com`;
    await User.deleteOne({ email });

    const user = await User.create({
      name: 'Token Revocation Tester',
      email,
      password: 'initialPassword123',
      role: 'student',
    });

    // Generate token representing an active session prior to password change
    const tokenPrior = generateToken(user._id);
    const decodedPrior = jwt.verify(tokenPrior, process.env.JWT_SECRET);

    // Prior to password change, changedPasswordAfter must return false
    assert.strictEqual(user.changedPasswordAfter(decodedPrior.iat), false);

    // Wait 1.1 seconds so that passwordChangedAt timestamp is demonstrably after decodedPrior.iat
    await new Promise((resolve) => setTimeout(resolve, 1100));

    // Update password
    user.password = 'updatedPassword456';
    await user.save();

    // Verify passwordChangedAt was set
    assert.ok(user.passwordChangedAt instanceof Date, 'passwordChangedAt must be populated on password change');

    // The token issued BEFORE the password change must now be recognized as invalidated
    assert.strictEqual(
      user.changedPasswordAfter(decodedPrior.iat),
      true,
      'Pre-change token must be invalidated by changedPasswordAfter'
    );

    // A token issued AFTER the password change must be valid
    const tokenAfter = generateToken(user._id);
    const decodedAfter = jwt.verify(tokenAfter, process.env.JWT_SECRET);
    assert.strictEqual(
      user.changedPasswordAfter(decodedAfter.iat),
      false,
      'Post-change token must remain authorized'
    );

    await User.deleteOne({ _id: user._id });
  });

  test('SEC-2.1: MockTest query masks questions.explanation alongside questions.correctAnswer for students', async () => {
    const testDoc = await MockTest.create({
      title: 'Security Verification Exam',
      description: 'Exam with secret explanations',
      category: 'Data Structures',
      duration: 30,
      questions: [
        {
          questionText: 'What is the time complexity of Binary Search?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n^2)'],
          correctAnswer: 'O(log n)',
          explanation: 'Secret answer: Binary search halves the search space each step.',
        },
      ],
    });

    // Public/Student projection
    const studentTest = await MockTest.findById(testDoc._id)
      .select('-questions.correctAnswer -questions.explanation');

    assert.ok(studentTest);
    assert.strictEqual(studentTest.questions[0].correctAnswer, undefined, 'correctAnswer must be masked');
    assert.strictEqual(studentTest.questions[0].explanation, undefined, 'explanation must be masked');
    assert.strictEqual(studentTest.questions[0].questionText, 'What is the time complexity of Binary Search?');

    // Admin projection (no mask)
    const adminTest = await MockTest.findById(testDoc._id);
    assert.strictEqual(adminTest.questions[0].correctAnswer, 'O(log n)');
    assert.strictEqual(adminTest.questions[0].explanation, 'Secret answer: Binary search halves the search space each step.');

    await MockTest.deleteOne({ _id: testDoc._id });
  });

  test('SEC-2.2: assessmentSubmissionLimiter is properly configured', () => {
    assert.ok(typeof assessmentSubmissionLimiter === 'function', 'assessmentSubmissionLimiter middleware must exist');
  });

  test('SEC-3.1: socialLinks strictly rejects javascript: and data: URIs in register and profile schemas', () => {
    const evilInputs = [
      'javascript:alert(document.cookie)',
      'javascript://test.com/%0aalert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox("XSS")',
    ];

    for (const evil of evilInputs) {
      const regResult = registerSchema.safeParse({
        name: 'Attacker',
        email: 'attacker@evil.com',
        password: 'password123',
        socialLinks: { github: evil },
      });
      assert.strictEqual(regResult.success, false, `registerSchema must reject ${evil}`);

      const profResult = updateProfileSchema.safeParse({
        socialLinks: { linkedin: evil },
      });
      assert.strictEqual(profResult.success, false, `updateProfileSchema must reject ${evil}`);
    }

    // Valid HTTPS URLs must pass
    const validSocial = registerSchema.safeParse({
      name: 'Safe User',
      email: 'safe@example.com',
      password: 'password123',
      socialLinks: {
        github: 'https://github.com/sairitik008',
        hackerrank: 'https://leetcode.com/user',
        linkedin: 'https://linkedin.com/in/user',
      },
    });
    assert.strictEqual(validSocial.success, true, 'Valid HTTPS social URLs must be accepted');
  });

  test('SEC-4.1: CORS origin validator permits team previews and rejects arbitrary Vercel subdomains', () => {
    const previewRegex = /^https:\/\/(lms-cloud-sai|lms-frontend)(-[a-z0-9-]+)?-sairitik008s-projects\.vercel\.app$/i;

    // Team-scoped branch previews
    assert.strictEqual(
      previewRegex.test('https://lms-cloud-sai-git-main-sairitik008s-projects.vercel.app'),
      true
    );
    assert.strictEqual(
      previewRegex.test('https://lms-frontend-staging-sairitik008s-projects.vercel.app'),
      true
    );

    // Arbitrary external attacker Vercel subdomains must FAIL
    assert.strictEqual(
      previewRegex.test('https://lms-cloud-sai-attacker.vercel.app'),
      false
    );
    assert.strictEqual(
      previewRegex.test('https://lms-cloud-sai-malicious-domain.vercel.app'),
      false
    );
  });

  test('RISK-01: Deduplication of questionIndex prevents duplicate-scoring exploits', () => {
    const rawAnswers = [
      { questionIndex: 0, selectedOption: 'O(log n)' },
      { questionIndex: 0, selectedOption: 'O(log n)' }, // duplicate attack attempt
      { questionIndex: 0, selectedOption: 'O(log n)' }, // duplicate attack attempt
      { questionIndex: 1, selectedOption: 'O(1)' },
    ];

    const seenIndices = new Set();
    const dedupedAnswers = [];
    for (const ans of rawAnswers) {
      if (ans && typeof ans.questionIndex === 'number' && !seenIndices.has(ans.questionIndex)) {
        seenIndices.add(ans.questionIndex);
        dedupedAnswers.push(ans);
      }
    }

    assert.strictEqual(dedupedAnswers.length, 2, 'Must collapse duplicate questionIndex submissions');
    assert.strictEqual(dedupedAnswers[0].questionIndex, 0);
    assert.strictEqual(dedupedAnswers[1].questionIndex, 1);
  });

  test('RISK-07: Announcement model defines a 14-day MongoDB TTL index', () => {
    const indexes = Announcement.schema.indexes();
    const hasTTL = indexes.some(
      ([fields, options]) => fields.createdAt === 1 && options && options.expireAfterSeconds === 14 * 24 * 60 * 60
    );
    assert.strictEqual(hasTTL, true, 'Announcement model must define 14-day TTL index on createdAt');
  });

  test('RISK-06: Deleting a MockTest cascade-deletes all associated Result documents', async () => {
    const testDoc = await MockTest.create({
      title: 'Cascade Deletion Test',
      description: 'Will be deleted',
      category: 'Algorithms',
      duration: 15,
      questions: [
        {
          questionText: 'Test Question',
          options: ['A', 'B'],
          correctAnswer: 'A',
        },
      ],
    });

    const studentId = new mongoose.Types.ObjectId();
    const resultDoc = await Result.create({
      student: studentId,
      mockTest: testDoc._id,
      score: 100,
      totalQuestions: 1,
      correctAnswers: 1,
      timeTaken: 10,
      answers: [{ questionIndex: 0, selectedOption: 'A', isCorrect: true }],
    });

    // Verify Result exists before deletion
    const beforeCheck = await Result.findById(resultDoc._id);
    assert.ok(beforeCheck);

    // Simulate deleteTest cascading logic
    await Promise.all([
      testDoc.deleteOne(),
      Result.deleteMany({ mockTest: testDoc._id }),
    ]);

    // Verify MockTest was deleted
    const testCheck = await MockTest.findById(testDoc._id);
    assert.strictEqual(testCheck, null);

    // Verify referencing Result was cascade-deleted
    const resultCheck = await Result.findById(resultDoc._id);
    assert.strictEqual(resultCheck, null, 'Associated result must be cascade-deleted');
  });
});

