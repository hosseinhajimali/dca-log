// CoinGecko ids are lowercase slugs. Anything else must never reach a request URL.
const COINGECKO_ID_PATTERN = /^[a-z0-9._-]+$/;

export function normalizeCoingeckoId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim().toLowerCase();
  return COINGECKO_ID_PATTERN.test(id) ? id : null;
}
