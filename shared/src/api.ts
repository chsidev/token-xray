import type { Snapshot } from './types';

/** Typed HTTP contract between the app and the Worker. */
export type ApiErrorCode = 'invalid_address' | 'invalid_request' | 'not_found' | 'rate_limited' | 'upstream' | 'internal';
export type ApiError = { error: ApiErrorCode };

export type HealthResponse = { ok: true; source: 'pro' | 'keyless' };

export type SnapshotsRequest = { addresses: string[] };
export type SnapshotsResponse = { snapshots: Snapshot[] };

export type PricesRequest = { addresses: string[] };
export type PricesResponse = { prices: Record<string, number | null> };

export const API_LIMITS = { snapshotsMax: 10, pricesMax: 100, bodyMaxBytes: 8192 } as const;
