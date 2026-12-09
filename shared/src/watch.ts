import { formatUsd, plural } from './format';
import { THRESHOLDS } from './thresholds';
import type { AlertEvent, Snapshot } from './types';

/** Fraction lost since `prev`, or null when either side is unknown or prev is not positive. */
function dropFraction(prev: number | null, next: number | null): number | null {
  if (prev === null || next === null || prev <= 0) return null;
  return (prev - next) / prev;
}

const pct = (fraction: number): string => `${Math.round(fraction * 100)}%`;

/** Compares two checks of the same token. Returns the single most important event, or null. */
export function diffSnapshots(prev: Snapshot, next: Snapshot): AlertEvent | null {
  const { address, symbol } = next;

  const liquidityDrop = dropFraction(prev.totalReserveUsd, next.totalReserveUsd);
  if (liquidityDrop !== null && liquidityDrop >= THRESHOLDS.alertDrop.liquidity) {
    return {
      address,
      kind: 'liquidity_drop',
      title: `${symbol}: liquidity fell ${pct(liquidityDrop)}`,
      body: `Liquidity dropped from ${formatUsd(prev.totalReserveUsd)} to ${formatUsd(next.totalReserveUsd)} since the last check.`,
    };
  }

  if (next.reds > prev.reds) {
    return {
      address,
      kind: 'new_red_flag',
      title: `${symbol}: new red flag`,
      body: `It now has ${plural(next.reds, 'red flag')}, up from ${prev.reds}.`,
    };
  }

  const priceDrop = dropFraction(prev.priceUsd, next.priceUsd);
  if (priceDrop !== null && priceDrop >= THRESHOLDS.alertDrop.price) {
    return {
      address,
      kind: 'price_drop',
      title: `${symbol}: price fell ${pct(priceDrop)}`,
      body: `Price dropped from ${formatUsd(prev.priceUsd)} to ${formatUsd(next.priceUsd)} since the last check.`,
    };
  }

  return null;
}
