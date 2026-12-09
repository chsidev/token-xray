const DASH = '—';

const isMoney = (n: number | null): n is number => n !== null && Number.isFinite(n) && n >= 0;

/** Trims trailing zeros: "1.500" -> "1.5", "2.00" -> "2". */
const trimZeros = (s: string): string => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

/** Counts with a unit, e.g. plural(3, 'red flag') -> "3 red flags". */
export function plural(n: number, word: string, pluralWord: string = `${word}s`): string {
  return `${n} ${n === 1 ? word : pluralWord}`;
}

export function formatUsd(n: number | null): string {
  if (!isMoney(n)) return DASH;
  if (n === 0) return '$0';
  if (n < 1e-6) return '<$0.000001';
  if (n < 1) return `$${trimZeros(n.toPrecision(4))}`;
  if (n < 1000) return `$${trimZeros(n.toFixed(2)).replace(/^(\d+\.\d)$/, '$10')}`;
  const rounded = Math.round(n);
  if (rounded < 1e6) return `$${rounded.toLocaleString('en-US')}`;
  return `$${abbreviate(rounded)}`;
}

function abbreviate(n: number): string {
  const units: [number, string][] = [
    [1e9, 'B'],
    [1e6, 'M'],
  ];
  for (const [size, suffix] of units) {
    if (n >= size) {
      const v = n / size;
      const text = v >= 100 ? Math.round(v).toString() : trimZeros(v.toFixed(1));
      // 999.96M rounds up to 1000M: promote it to the next unit.
      if (suffix === 'M' && Number(text) >= 1000) return '1B';
      return `${Number(text) >= 1000 ? Number(text).toLocaleString('en-US') : text}${suffix}`;
    }
  }
  return String(n);
}

export function formatPct(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return DASH;
  return `${n.toFixed(1)}%`;
}

/** Whole seconds since `iso`, or null when missing, unparsable, or in the future. */
export function ageSeconds(iso: string | null, now: Date): number | null {
  if (iso === null) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const s = Math.floor((now.getTime() - t) / 1000);
  return s < 0 ? null : s;
}

export function formatAge(iso: string | null, now: Date): string {
  const s = ageSeconds(iso, now);
  if (s === null) return DASH;
  if (s < 60) return 'just now';
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return plural(minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return plural(hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days < 30) return plural(days, 'day');
  if (days < 365) return plural(Math.floor(days / 30), 'month');
  return plural(Math.floor(days / 365), 'year');
}
