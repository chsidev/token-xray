import { describe, expect, it } from 'vitest';
import { formatAge, formatPct, formatUsd, plural } from '../src';

describe('formatUsd', () => {
  it('handles extreme and missing values', () => {
    expect(formatUsd(1e-9)).toBe('<$0.000001');
    expect(formatUsd(null)).toBe('—');
    expect(formatUsd(NaN)).toBe('—');
    expect(formatUsd(Infinity)).toBe('—');
    expect(formatUsd(-5)).toBe('—');
    expect(formatUsd(0)).toBe('$0');
  });
  it('keeps about 4 significant digits below $1', () => {
    expect(formatUsd(0.00002345)).toBe('$0.00002345');
    expect(formatUsd(0.5)).toBe('$0.5');
    expect(formatUsd(0.123456)).toBe('$0.1235');
  });
  it('uses cents under $1,000 and commas below $1M', () => {
    expect(formatUsd(12.5)).toBe('$12.50');
    expect(formatUsd(150)).toBe('$150');
    expect(formatUsd(6200)).toBe('$6,200');
    expect(formatUsd(49_999.4)).toBe('$49,999');
  });
  it('abbreviates millions and billions', () => {
    expect(formatUsd(612_000_000)).toBe('$612M');
    expect(formatUsd(1_500_000)).toBe('$1.5M');
    expect(formatUsd(1_200_000_000)).toBe('$1.2B');
    expect(formatUsd(999_999.9)).toBe('$1M');
  });
});

describe('formatPct', () => {
  it('formats one decimal', () => {
    expect(formatPct(43.572)).toBe('43.6%');
    expect(formatPct(0)).toBe('0.0%');
  });
  it('shows a dash for missing values', () => {
    expect(formatPct(null)).toBe('—');
    expect(formatPct(NaN)).toBe('—');
  });
});

describe('formatAge', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const s = 1000;
  const h = 3600 * s;
  const d = 24 * h;
  it('handles seconds, minutes, hours', () => {
    expect(formatAge(ago(45 * s), now)).toBe('just now');
    expect(formatAge(ago(60 * s), now)).toBe('1 minute');
    expect(formatAge(ago(5 * 60 * s), now)).toBe('5 minutes');
    expect(formatAge(ago(h), now)).toBe('1 hour');
    expect(formatAge(ago(3 * h), now)).toBe('3 hours');
  });
  it('handles days, months, years', () => {
    expect(formatAge(ago(d), now)).toBe('1 day');
    expect(formatAge(ago(6 * d), now)).toBe('6 days');
    expect(formatAge(ago(65 * d), now)).toBe('2 months');
    expect(formatAge(ago(400 * d), now)).toBe('1 year');
    expect(formatAge(ago(800 * d), now)).toBe('2 years');
  });
  it('shows a dash for null, bad or future dates', () => {
    expect(formatAge(null, now)).toBe('—');
    expect(formatAge('not a date', now)).toBe('—');
    expect(formatAge(new Date(now.getTime() + d).toISOString(), now)).toBe('—');
  });
});

describe('plural', () => {
  it('includes the count and pluralises', () => {
    expect(plural(1, 'red flag')).toBe('1 red flag');
    expect(plural(3, 'red flag')).toBe('3 red flags');
    expect(plural(0, 'red flag')).toBe('0 red flags');
    expect(plural(1, 'thing to watch', 'things to watch')).toBe('1 thing to watch');
    expect(plural(2, 'thing to watch', 'things to watch')).toBe('2 things to watch');
  });
});
