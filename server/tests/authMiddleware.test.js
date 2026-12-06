const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const { protect, admin } = require('../middleware/authMiddleware');
const generateToken = require('../utils/generateToken');

const createMockRes = () => ({
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
});

describe('Unit Tests: authMiddleware', () => {
  before(async () => {
    const uri = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/lms_test';
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    }
  });

  after(async () => {
    await mongoose.connection.close();
  });

  test('protect rejects requests with no Authorization header (401)', async () => {
    const req = { headers: {} };
    const res = createMockRes();
    let capturedErr = null;

    await protect(req, res, (err) => {
      capturedErr = err;
    });

    assert.strictEqual(res.statusCode, 401);
    assert.ok(capturedErr);
    assert.match(capturedErr.message, /no token/i);
  });

  test('protect rejects non-Bearer Authorization scheme (401)', async () => {
    const req = { headers: { authorization: 'Basic dXNlcjpwYXNz' } };
    const res = createMockRes();
    let capturedErr = null;

    await protect(req, res, (err) => {
      capturedErr = err;
    });

    assert.strictEqual(res.statusCode, 401);
    assert.ok(capturedErr);
    assert.match(capturedErr.message, /no token/i);
  });

  test('protect rejects malformed or tampered JWT (401)', async () => {
    const req = { headers: { authorization: 'Bearer invalid.jwt.token' } };
    const res = createMockRes();
    let capturedErr = null;

    await protect(req, res, (err) => {
      capturedErr = err;
    });

    assert.strictEqual(res.statusCode, 401);
    assert.ok(capturedErr);
    assert.match(capturedErr.message, /token failed/i);
  });

  test('protect rejects valid JWT when user no longer exists in DB (401)', async () => {
    const ghostId = new mongoose.Types.ObjectId().toString();
    const token = generateToken(ghostId);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    let capturedErr = null;

    await protect(req, res, (err) => {
      capturedErr = err;
    });

    assert.strictEqual(res.statusCode, 401);
    assert.ok(capturedErr);
    assert.match(capturedErr.message, /token failed|not found/i);
  });

  test('admin rejects unauthenticated request without req.user (403)', () => {
    const req = {};
    const res = createMockRes();

    assert.throws(() => admin(req, res, () => {}), /Not authorized as an admin/);
    assert.strictEqual(res.statusCode, 403);
  });
});

