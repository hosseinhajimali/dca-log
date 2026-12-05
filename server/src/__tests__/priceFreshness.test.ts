import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const fetchAndCachePrices = vi.hoisted(() => vi.fn());
vi.mock('../services/priceService', () => ({ fetchAndCachePrices }));

import { isStale, refreshStalePrices, staleAfterMs } from '../services/priceFreshness';

beforeEach(() => {
  vi.useFakeTimers();
  fetchAndCachePrices.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe('price freshness', () => {
  it('treats missing and old prices as stale', () => {
    expect(isStale(undefined)).toBe(true);
    expect(isStale(new Date())).toBe(false);
    expect(isStale(new Date(Date.now() - staleAfterMs() - 1))).toBe(true);
  });

  it('allows two runs of a slow cron before calling prices stale', () => {
    expect(staleAfterMs({ CRON_INTERVAL_MINUTES: '5' })).toBe(15 * 60_000);
    expect(staleAfterMs({ CRON_INTERVAL_MINUTES: '30' })).toBe(60 * 60_000);
  });

  it('refreshes once per minute per symbol', async () => {
    await refreshStalePrices(['AAA']);
    await refreshStalePrices(['AAA']);
    expect(fetchAndCachePrices).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    await refreshStalePrices(['AAA']);
    expect(fetchAndCachePrices).toHaveBeenCalledTimes(2);
  });

  it('does not hang when the price source does', async () => {
    fetchAndCachePrices.mockReturnValue(new Promise(() => {}));
    const waiting = refreshStalePrices(['BBB']);
    await vi.advanceTimersByTimeAsync(8_000);
    await expect(waiting).resolves.toBeUndefined();
  });

  it('survives a failed refresh', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchAndCachePrices.mockRejectedValue(new Error('offline'));
    await expect(refreshStalePrices(['CCC'])).resolves.toBeUndefined();
  });
});
