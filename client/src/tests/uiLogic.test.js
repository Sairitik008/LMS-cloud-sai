import { describe, it, expect } from 'vitest';

describe('Client UI Logic: Readiness Tiers & Pacing Engine', () => {
  const getReadinessTier = (score) => {
    if (score >= 75) {
      return {
        label: 'Placement Ready 🚀',
        color: 'text-emerald-400',
        note: 'High interview confidence'
      };
    }
    if (score >= 50) {
      return {
        label: 'Steady Contender ⚡',
        color: 'text-sky-400',
        note: 'Keep practicing timed MCQs'
      };
    }
    return {
      label: 'Explorer Mode 🌱',
      color: 'text-amber-400',
      note: 'Take a test to calibrate'
    };
  };

  it('correctly maps scores to readiness tiers', () => {
    expect(getReadinessTier(95).label).toBe('Placement Ready 🚀');
    expect(getReadinessTier(75).label).toBe('Placement Ready 🚀');
    expect(getReadinessTier(74).label).toBe('Steady Contender ⚡');
    expect(getReadinessTier(50).label).toBe('Steady Contender ⚡');
    expect(getReadinessTier(49).label).toBe('Explorer Mode 🌱');
    expect(getReadinessTier(0).label).toBe('Explorer Mode 🌱');
  });

  it('accurately computes student cohort average score across test results', () => {
    const computeAvg = (results) => {
      if (!results || results.length === 0) return 0;
      return Math.round(results.reduce((acc, r) => acc + (r.score || 0), 0) / results.length);
    };

    expect(computeAvg([])).toBe(0);
    expect(computeAvg([{ score: 100 }, { score: 50 }])).toBe(75);
    expect(computeAvg([{ score: 80 }, { score: 90 }, { score: 85 }])).toBe(85);
    expect(computeAvg([{ score: 33 }, { score: 66 }])).toBe(50);
  });

  it('formats exam countdown timer seconds into MM:SS format with padding', () => {
    const formatTime = (seconds) => {
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(9)).toBe('00:09');
    expect(formatTime(60)).toBe('01:00');
    expect(formatTime(105)).toBe('01:45');
    expect(formatTime(3600)).toBe('60:00');
  });

  it('determines time-of-day greeting from 24-hour timestamp', () => {
    const getGreeting = (hour) => {
      if (hour < 12) return 'Good morning';
      if (hour < 17) return 'Good afternoon';
      return 'Good evening';
    };

    expect(getGreeting(8)).toBe('Good morning');
    expect(getGreeting(11)).toBe('Good morning');
    expect(getGreeting(12)).toBe('Good afternoon');
    expect(getGreeting(16)).toBe('Good afternoon');
    expect(getGreeting(17)).toBe('Good evening');
    expect(getGreeting(23)).toBe('Good evening');
  });
});

