const { test, describe } = require('node:test');
const assert = require('node:assert');

const {
  objectIdSchema,
  paginationQuerySchema,
  registerSchema,
  createCourseSchema,
} = require('../validators/schemas');

describe('Unit Tests: validation schemas', () => {
  test('objectIdSchema accepts 24 hexadecimal characters only', () => {
    assert.strictEqual(objectIdSchema.safeParse('507f1f77bcf86cd799439011').success, true);
    assert.strictEqual(objectIdSchema.safeParse('507f1f77bcf86cd79943901g').success, false);
    assert.strictEqual(objectIdSchema.safeParse('507f1f77bcf86cd79943901').success, false);
  });

  test('registerSchema normalizes fields and parses JSON-encoded lists', () => {
    const result = registerSchema.safeParse({
      name: '  Ada Lovelace  ',
      email: ' ADA@EXAMPLE.COM ',
      password: 'secure-password',
      skills: '["JavaScript","Node.js"]',
    });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data.name, 'Ada Lovelace');
    assert.strictEqual(result.data.email, 'ada@example.com');
    assert.deepStrictEqual(result.data.skills, ['JavaScript', 'Node.js']);
  });

  test('registerSchema rejects unsafe social profile URLs', () => {
    const result = registerSchema.safeParse({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'secure-password',
      socialLinks: { github: 'javascript:alert(1)' },
    });

    assert.strictEqual(result.success, false);
    assert.ok(result.error.issues.some((issue) => issue.path.includes('github')));
  });

  test('paginationQuerySchema rejects invalid pages and unknown query fields', () => {
    assert.strictEqual(paginationQuerySchema.safeParse({ pageNumber: '2' }).success, true);
    assert.strictEqual(paginationQuerySchema.safeParse({ pageNumber: '0' }).success, false);
    assert.strictEqual(paginationQuerySchema.safeParse({ unexpected: 'value' }).success, false);
  });

  test('createCourseSchema rejects unsafe media URL schemes', () => {
    const result = createCourseSchema.safeParse({
      title: 'JavaScript Basics',
      description: 'Learn the fundamentals of JavaScript.',
      category: 'Programming',
      thumbnail: 'data:text/html,<script>alert(1)</script>',
    });

    assert.strictEqual(result.success, false);
    assert.ok(result.error.issues.some((issue) => issue.path.includes('thumbnail')));
  });
});
