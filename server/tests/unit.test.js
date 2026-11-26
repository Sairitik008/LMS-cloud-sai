const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const generateToken = require('../utils/generateToken');
const User = require('../models/User');

describe('Unit Tests: Core Back-End Logic', () => {
  before(async () => {
    const uri = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/lms_test';
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    }
  });

  after(async () => {
    await mongoose.connection.close();
  });

  test('generateToken creates valid JWT token signed with JWT_SECRET', () => {
    const sampleId = new mongoose.Types.ObjectId().toString();
    const token = generateToken(sampleId);

    assert.ok(typeof token === 'string' && token.length > 20, 'Token should be a non-empty string');
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    assert.strictEqual(decoded.id, sampleId, 'Decoded token ID must match input ID');
  });

  test('User model hashes password on save and matchPassword verifies it', async () => {
    const testEmail = `unit_test_${Date.now()}@example.com`;
    const plainPassword = 'mySecretPassword123';

    // Cleanup previous if exists
    await User.deleteOne({ email: testEmail });

    const user = await User.create({
      name: 'Unit Test User',
      email: testEmail,
      password: plainPassword,
      role: 'student',
    });

    assert.notStrictEqual(user.password, plainPassword, 'Password must be hashed with bcrypt');
    assert.ok(user.password.startsWith('$2'), 'Hashed password should start with $2 bcrypt prefix');

    const isMatch = await user.matchPassword(plainPassword);
    assert.strictEqual(isMatch, true, 'matchPassword must return true for correct password');

    const isWrong = await user.matchPassword('wrongPassword');
    assert.strictEqual(isWrong, false, 'matchPassword must return false for incorrect password');

    // Clean up
    await User.deleteOne({ _id: user._id });
  });

  test('CORS origin filtering allows valid origins and rejects unauthorized ones', () => {
    const allowed = ['http://localhost:5173', 'http://localhost:3000'];
    const isAllowed = (origin) => {
      if (!origin) return true;
      const clean = origin.replace(/\/+$/, '');
      if (allowed.includes(clean)) return true;
      if (clean.endsWith('.vercel.app')) return true;
      return false;
    };

    assert.strictEqual(isAllowed('http://localhost:5173/'), true, 'Should allow localhost with trailing slash');
    assert.strictEqual(isAllowed('https://my-lms-app.vercel.app'), true, 'Should allow vercel.app domains');
    assert.strictEqual(isAllowed('https://random-attacker.com'), false, 'Should reject unauthorized domains');
    assert.strictEqual(isAllowed(null), true, 'Should allow requests with no origin header (curl/mobile)');
  });

  test('sanitizeNoSql strips MongoDB operators ($gt, $ne, $where) to prevent NoSQL injection', () => {
    const { sanitizeNoSql } = require('../middleware/sanitizeMiddleware');
    const mockReq = {
      body: {
        username: 'student1',
        password: { $ne: 'random' },
        nested: { $gt: 5, validKey: 'safe' },
      },
      params: { id: '123' },
      query: { 'filter.injection': 'evil', search: 'valid' },
    };

    let nextCalled = false;
    sanitizeNoSql(mockReq, {}, () => { nextCalled = true; });

    assert.strictEqual(nextCalled, true, 'sanitizeNoSql must call next()');
    assert.strictEqual(mockReq.body.password.$ne, undefined, '$ne operator must be stripped from body');
    assert.strictEqual(mockReq.body.nested.$gt, undefined, '$gt operator must be stripped from nested object');
    assert.strictEqual(mockReq.body.nested.validKey, 'safe', 'Legitimate object keys must be preserved');
    assert.strictEqual(mockReq.query['filter.injection'], undefined, 'Dot-delimited operator paths must be stripped');
    assert.strictEqual(mockReq.query.search, 'valid', 'Legitimate query param must be preserved');
  });

  test('escapeRegex escapes metacharacters and handles non-string inputs safely', () => {
    const escapeRegex = require('../utils/escapeRegex');

    assert.strictEqual(escapeRegex(''), '');
    assert.strictEqual(escapeRegex(null), '');
    assert.strictEqual(escapeRegex(undefined), '');
    assert.strictEqual(escapeRegex(12345), '');

    const dangerous = 'user.*+?^${}()|[]\\#input';
    const escaped = escapeRegex(dangerous);
    assert.strictEqual(escaped.includes('.*'), false, 'Metacharacters must be escaped');
    assert.strictEqual(new RegExp(escaped).test(dangerous), true, 'Escaped pattern matches exact literal string');
  });

  test('admin middleware grants access for admin role and blocks student role with 403', () => {
    const { admin } = require('../middleware/authMiddleware');

    // Admin user test
    const adminReq = { user: { name: 'Admin User', role: 'admin' } };
    let adminNextCalled = false;
    admin(adminReq, {}, () => { adminNextCalled = true; });
    assert.strictEqual(adminNextCalled, true, 'admin() must call next() for role: admin');

    // Student user test
    const studentReq = { user: { name: 'Student User', role: 'student' } };
    const mockRes = {
      statusCode: null,
      status(code) { this.statusCode = code; return this; }
    };
    assert.throws(() => {
      admin(studentReq, mockRes, () => {});
    }, /Not authorized as an admin/);
    assert.strictEqual(mockRes.statusCode, 403, 'Must set HTTP status 403 for non-admin');
  });

  test('Result model defines compound indexes and 30-day TTL index', () => {
    const Result = require('../models/Result');
    const indexes = Result.schema.indexes();

    // Check student compound index
    const hasStudentIndex = indexes.some(([idx]) => idx.student === 1 && idx.createdAt === -1);
    assert.ok(hasStudentIndex, 'Result schema must define index { student: 1, createdAt: -1 }');

    // Check mockTest compound index
    const hasMockTestIndex = indexes.some(([idx]) => idx.mockTest === 1 && idx.score === -1);
    assert.ok(hasMockTestIndex, 'Result schema must define index { mockTest: 1, score: -1 }');

    // Check TTL index
    const ttlIndex = indexes.find(([idx, opt]) => idx.createdAt === 1 && opt && typeof opt.expireAfterSeconds === 'number');
    assert.ok(ttlIndex, 'Result schema must define TTL index on createdAt');
    assert.strictEqual(ttlIndex[1].expireAfterSeconds, 30 * 24 * 60 * 60, 'TTL must equal 30 days in seconds');
  });

  test('Announcement model defines reverse chronological index on createdAt', () => {
    const Announcement = require('../models/Announcement');
    const indexes = Announcement.schema.indexes();
    const hasCreatedIndex = indexes.some(([idx]) => idx.createdAt === -1);
    assert.ok(hasCreatedIndex, 'Announcement schema must define index { createdAt: -1 }');
  });
});
