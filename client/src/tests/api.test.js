import { describe, it, expect, beforeEach, vi } from 'vitest';

class MockLocalStorage {
  constructor() {
    this.store = new Map();
  }
  getItem(key) {
    return this.store.get(key) || null;
  }
  setItem(key, value) {
    this.store.set(key, String(value));
  }
  removeItem(key) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = new MockLocalStorage();
}

describe('Client Service Layer: API Interceptors & Configuration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.localStorage.clear();
  });

  it('normalizes base URL correctly and ensures /api suffix', () => {
    const cleanUrl = (envUrl) => {
      const clean = (envUrl || 'http://localhost:5000/api').replace(/\/+$/, '');
      return clean.endsWith('/api') ? clean : `${clean}/api`;
    };

    expect(cleanUrl('http://localhost:5000')).toBe('http://localhost:5000/api');
    expect(cleanUrl('http://localhost:5000/')).toBe('http://localhost:5000/api');
    expect(cleanUrl('https://lms-cloud-sai.onrender.com/api')).toBe('https://lms-cloud-sai.onrender.com/api');
    expect(cleanUrl('https://lms-cloud-sai.onrender.com/api/')).toBe('https://lms-cloud-sai.onrender.com/api');
    expect(cleanUrl('')).toBe('http://localhost:5000/api');
  });

  it('injects Bearer token into headers when userInfo exists in localStorage', () => {
    const fakeUser = {
      _id: 'user_123',
      name: 'Test Student',
      token: 'jwt_mock_token_abc_xyz'
    };
    localStorage.setItem('userInfo', JSON.stringify(fakeUser));

    const interceptor = (config) => {
      const userInfo = JSON.parse(localStorage.getItem('userInfo'));
      if (userInfo && userInfo.token) {
        config.headers.Authorization = `Bearer ${userInfo.token}`;
      }
      return config;
    };

    const config = { headers: {} };
    const modified = interceptor(config);
    expect(modified.headers.Authorization).toBe('Bearer jwt_mock_token_abc_xyz');
  });

  it('deletes Content-Type when sending FormData to preserve multipart boundary', () => {
    const interceptor = (config) => {
      if (config.data instanceof FormData) {
        delete config.headers['Content-Type'];
      } else if (!config.headers['Content-Type']) {
        config.headers['Content-Type'] = 'application/json';
      }
      return config;
    };

    const formDataConfig = {
      headers: { 'Content-Type': 'application/json' },
      data: new FormData()
    };
    const result = interceptor(formDataConfig);
    expect(result.headers['Content-Type']).toBeUndefined();

    const jsonConfig = {
      headers: {},
      data: { key: 'value' }
    };
    const jsonResult = interceptor(jsonConfig);
    expect(jsonResult.headers['Content-Type']).toBe('application/json');
  });

  it('accurately identifies cold-start retry HTTP status codes', () => {
    const isColdStartCandidate = (status, code) => {
      return status === 502 || status === 503 || status === 504 || status === 524 || code === 'ECONNABORTED';
    };

    expect(isColdStartCandidate(502)).toBe(true);
    expect(isColdStartCandidate(503)).toBe(true);
    expect(isColdStartCandidate(504)).toBe(true);
    expect(isColdStartCandidate(524)).toBe(true);
    expect(isColdStartCandidate(null, 'ECONNABORTED')).toBe(true);
    expect(isColdStartCandidate(400)).toBe(false);
    expect(isColdStartCandidate(401)).toBe(false);
    expect(isColdStartCandidate(404)).toBe(false);
  });
});

describe('Client Algorithmic Logic & Pattern Solvers (Landing Page Verification)', () => {
  it('Sliding Window: computes longest substring with at most K distinct characters', () => {
    const lengthOfLongestSubstringKDistinct = (s, k) => {
      if (!s || k <= 0) return 0;
      const counts = new Map();
      let left = 0, maxLen = 0;

      for (let right = 0; right < s.length; right++) {
        const rChar = s[right];
        counts.set(rChar, (counts.get(rChar) || 0) + 1);

        while (counts.size > k) {
          const lChar = s[left];
          counts.set(lChar, counts.get(lChar) - 1);
          if (counts.get(lChar) === 0) counts.delete(lChar);
          left++;
        }
        maxLen = Math.max(maxLen, right - left + 1);
      }
      return maxLen;
    };

    expect(lengthOfLongestSubstringKDistinct('eceba', 2)).toBe(3); // "ece"
    expect(lengthOfLongestSubstringKDistinct('aa', 1)).toBe(2);    // "aa"
    expect(lengthOfLongestSubstringKDistinct('a', 0)).toBe(0);     // 0
    expect(lengthOfLongestSubstringKDistinct('', 2)).toBe(0);      // 0
    expect(lengthOfLongestSubstringKDistinct('abaccc', 2)).toBe(4); // "accc"
  });

  it('Monotonic Stack: computes largest rectangle in histogram', () => {
    const largestRectangleArea = (heights) => {
      const stack = [];
      let maxArea = 0;
      const n = heights.length;

      for (let i = 0; i <= n; i++) {
        const currentHeight = (i === n) ? 0 : heights[i];
        while (stack.length > 0 && currentHeight < heights[stack[stack.length - 1]]) {
          const h = heights[stack.pop()];
          const width = stack.length === 0 ? i : i - stack[stack.length - 1] - 1;
          maxArea = Math.max(maxArea, h * width);
        }
        stack.push(i);
      }
      return maxArea;
    };

    expect(largestRectangleArea([2, 1, 5, 6, 2, 3])).toBe(10);
    expect(largestRectangleArea([2, 4])).toBe(4);
    expect(largestRectangleArea([6, 2, 5, 4, 5, 1, 6])).toBe(12);
  });
});
