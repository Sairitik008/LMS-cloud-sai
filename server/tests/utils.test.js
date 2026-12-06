const { test, describe } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

const escapeRegex = require('../utils/escapeRegex');
const generateToken = require('../utils/generateToken');

describe('Unit Tests: server/utils', () => {
  describe('escapeRegex', () => {
    test('returns empty string for non-string inputs', () => {
      assert.strictEqual(escapeRegex(null), '');
      assert.strictEqual(escapeRegex(undefined), '');
      assert.strictEqual(escapeRegex(42), '');
      assert.strictEqual(escapeRegex(true), '');
      assert.strictEqual(escapeRegex({}), '');
      assert.strictEqual(escapeRegex(['a']), '');
    });

    test('escapes all regex metacharacters and whitespace', () => {
      const input = 'a-b[c]{d}(e)*+?.,\\^$|# f\tg';
      const escaped = escapeRegex(input);
      const regex = new RegExp(`^${escaped}$`);

      assert.strictEqual(regex.test(input), true);
      assert.strictEqual(regex.test('axb[c]{d}(e)*+?.,\\^$|# f\tg'), false);
    });

    test('leaves plain alphanumeric and unicode strings intact', () => {
      assert.strictEqual(escapeRegex('JavaDSA2026'), 'JavaDSA2026');
      assert.strictEqual(escapeRegex('C++'), 'C\\+\\+');
    });
  });

  describe('generateToken', () => {
    test('signs a 3-part JWT containing id, iat, and exp claims', () => {
      const originalSecret = process.env.JWT_SECRET;
      process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit_test_secret_key_12345';

      try {
        const token = generateToken('507f1f77bcf86cd799439011');
        assert.strictEqual(token.split('.').length, 3);

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        assert.strictEqual(decoded.id, '507f1f77bcf86cd799439011');
        assert.strictEqual(typeof decoded.iat, 'number');
        assert.strictEqual(typeof decoded.exp, 'number');
        assert.ok(decoded.exp > decoded.iat);
      } finally {
        process.env.JWT_SECRET = originalSecret;
      }
    });

    test('respects custom JWT_EXPIRE duration', () => {
      const originalSecret = process.env.JWT_SECRET;
      const originalExpire = process.env.JWT_EXPIRE;
      process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit_test_secret_key_12345';
      process.env.JWT_EXPIRE = '2h';

      try {
        const token = generateToken('user-123');
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        assert.strictEqual(decoded.exp - decoded.iat, 7200);
      } finally {
        process.env.JWT_SECRET = originalSecret;
        if (originalExpire === undefined) {
          delete process.env.JWT_EXPIRE;
        } else {
          process.env.JWT_EXPIRE = originalExpire;
        }
      }
    });

    test('throws when JWT_SECRET is missing', () => {
      const originalSecret = process.env.JWT_SECRET;
      delete process.env.JWT_SECRET;

      try {
        assert.throws(() => generateToken('user-123'));
      } finally {
        process.env.JWT_SECRET = originalSecret;
      }
    });
  });
});

