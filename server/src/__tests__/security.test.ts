import { describe, it, expect, vi, beforeEach } from 'vitest';

const db = vi.hoisted(() => ({ user: { findUnique: vi.fn() } }));
vi.mock('../lib/prisma', () => ({ prisma: db }));

import { isTrustedHost, listenHost } from '../lib/hosts';
import { safeIntervalDays, safeScheduledTime } from '../lib/scheduleInput';
import { finishOAuthState, startOAuthState } from '../lib/oauthState';
import { createGoalSchema, updateGoalSchema } from '../lib/goalInput';
import { computeNextPurchaseDate } from '../services/dcaService';
import { requireAuth, signToken } from '../middleware/auth';

beforeEach(() => vi.resetAllMocks());

describe('local mode exposure', () => {
  it('rejects domains that could be rebound to this machine', () => {
    for (const host of ['localhost:3001', '127.0.0.1:3001', '[::1]:3001', '100.64.0.1:3000', 'mac.tail1.ts.net', 'my-mac.local']) {
      expect(isTrustedHost(host, '')).toBe(true);
    }
    expect(isTrustedHost('attacker.example.com:3001', '')).toBe(false);
    expect(isTrustedHost('127.0.0.1.attacker.com', '')).toBe(false);
    expect(isTrustedHost('app.example.com', 'app.example.com')).toBe(true);
  });

  it('listens on loopback only when there is no login', () => {
    expect(listenHost({ LOCAL_MODE: 'true' })).toBe('127.0.0.1');
    expect(listenHost({ LOCAL_MODE: 'false' })).toBeUndefined();
    expect(listenHost({ LOCAL_MODE: 'true', HOST: '0.0.0.0' })).toBe('0.0.0.0');
  });
});

describe('sessions', () => {
  const attempt = async (token: string, passwordHash: string | null) => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', passwordHash });
    const next = vi.fn();
    await requireAuth({ headers: { authorization: `Bearer ${token}` } } as never, {} as never, next);
    return next.mock.calls[0][0];
  };

  it('end when the password changes or is removed', async () => {
    const token = signToken('u1', 'old-hash');
    expect(await attempt(token, 'old-hash')).toBeUndefined();
    expect(await attempt(token, 'new-hash')).toMatchObject({ statusCode: 401 });
    expect(await attempt(token, null)).toMatchObject({ statusCode: 401 });
  });
});

describe('Google sign-in state', () => {
  const nonce = 'a'.repeat(32);
  const res = () => ({ cookie: vi.fn(), clearCookie: vi.fn() }) as never;

  it('only completes in the browser that started it', () => {
    const state = startOAuthState({ query: { cn: nonce } } as never, res())!;
    const back = (cookie: string) => finishOAuthState({ query: { state }, headers: { cookie } } as never, res());
    expect(back(`other=1; dcalog_oauth=${state}`)).toBe(nonce);
    expect(back('')).toBeNull();
    expect(back('dcalog_oauth=something-else')).toBeNull();
  });

  it('needs a well-formed client nonce', () => {
    expect(startOAuthState({ query: { cn: 'x&token=y' } } as never, res())).toBeNull();
  });
});

describe('imported schedules', () => {
  it('replaces unusable values', () => {
    expect(safeScheduledTime('21:30')).toBe('21:30');
    expect(safeScheduledTime('nonsense')).toBe('08:00');
    expect(safeIntervalDays(-3)).toBeNull();
    expect(safeIntervalDays('14')).toBe(14);
    expect(Number.isNaN(computeNextPurchaseDate(new Date('2026-01-01'), 'WEEKLY', null, 'bad').getTime())).toBe(false);
  });
});

describe('goal input', () => {
  it('accepts form values and rejects wrong types', () => {
    expect(createGoalSchema.safeParse({ type: 'ACCUMULATION', name: 'Stack', targetQty: '1.5', deadline: '' }).success).toBe(true);
    expect(createGoalSchema.safeParse({ type: 'NOPE', name: 'x' }).success).toBe(false);
    expect(updateGoalSchema.safeParse({ name: 5 }).success).toBe(false);
    expect(updateGoalSchema.parse({ isCompleted: true })).toEqual({ isCompleted: true });
  });
});
