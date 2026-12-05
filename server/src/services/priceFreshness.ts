import { fetchAndCachePrices } from './priceService';

const MINUTE = 60_000;
// One attempt per symbol per minute, so reloading the page cannot burn the quota.
const RETRY_AFTER_MS = MINUTE;
// The dashboard waits this long, then answers with whatever is cached.
const MAX_WAIT_MS = 8_000;

const attempts = new Map<string, { at: number; done: Promise<void> }>();

// 15 minutes, or two cron runs when the cron is deliberately slower than that.
export function staleAfterMs(env: NodeJS.ProcessEnv = process.env): number {
  const interval = parseInt(env.CRON_INTERVAL_MINUTES || env.PRICE_REFRESH_INTERVAL || '5', 10);
  return Math.max(15, Number.isFinite(interval) ? interval * 2 : 0) * MINUTE;
}

export function isStale(fetchedAt: Date | undefined, now = Date.now()): boolean {
  return !fetchedAt || now - fetchedAt.getTime() > staleAfterMs();
}

export async function refreshStalePrices(symbols: string[]): Promise<void> {
  if (!symbols.length) return;
  const now = Date.now();
  const due = symbols.filter((s) => now - (attempts.get(s)?.at ?? -Infinity) >= RETRY_AFTER_MS);

  if (due.length) {
    const done = fetchAndCachePrices(due).catch((err) => {
      console.error('[PriceFreshness] Refresh failed:', err);
    });
    for (const s of due) attempts.set(s, { at: now, done });
  }

  // Includes refreshes another request already started.
  const pending = Promise.all(symbols.map((s) => attempts.get(s)?.done));
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    pending,
    new Promise<void>((resolve) => { timer = setTimeout(resolve, MAX_WAIT_MS); }),
  ]);
  clearTimeout(timer);
}
