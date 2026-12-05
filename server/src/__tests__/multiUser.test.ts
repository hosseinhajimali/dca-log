import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import bcrypt from 'bcryptjs';

// No database: every Prisma call is a spy.
const db = vi.hoisted(() => {
  const model = () => ({
    findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(),
    create: vi.fn(), update: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(),
  });
  const client = {
    user: model(), asset: model(), dcaPlan: model(), transaction: model(),
    notification: model(), feedback: model(), $transaction: vi.fn(),
  };
  return client;
});
vi.mock('../lib/prisma', () => ({ prisma: db }));

import { configProblems, trustProxySetting } from '../lib/config';
import { normalizeCoingeckoId } from '../lib/coingecko';
import { deleteUserAndData } from '../lib/users';
import { findOrCreateGoogleUser } from '../services/googleAccount';
import { requireAuth, signToken } from '../middleware/auth';
import { deleteMe } from '../controllers/authController';
import { createTransaction } from '../controllers/transactionsController';
import { createGoal } from '../controllers/goalsController';
import { checkDcaReminders } from '../services/cronService';
import { computeNextPurchaseDate } from '../services/dcaService';
import { parseSimulationRange } from '../services/simulationUtils';

const res = () => {
  const r = { status: vi.fn(), json: vi.fn() };
  r.status.mockReturnValue(r);
  return r;
};

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));
});

describe('configProblems', () => {
  const secret = 'a'.repeat(64);
  const production = {
    NODE_ENV: 'production', LOCAL_MODE: 'false', JWT_SECRET: secret, CLIENT_ORIGIN: 'https://app.example.com',
  };

  it('leaves local development alone', () => {
    expect(configProblems({ NODE_ENV: 'development', LOCAL_MODE: 'true', JWT_SECRET: 'lif_is_too_short' })).toEqual([]);
  });

  it('accepts a complete production setup', () => {
    expect(configProblems(production)).toEqual([]);
  });

  it.each([
    undefined, 'short', 'lif_is_too_short', 'change_this_to_a_long_random_secret_before_production',
  ])('rejects the secret %s', (JWT_SECRET) => {
    expect(configProblems({ ...production, JWT_SECRET })).toHaveLength(1);
  });

  it('rejects local mode in production unless explicitly allowed', () => {
    expect(configProblems({ ...production, LOCAL_MODE: 'true' })).toHaveLength(1);
    expect(configProblems({ ...production, LOCAL_MODE: 'true', ALLOW_LOCAL_MODE_IN_PRODUCTION: 'true' })).toEqual([]);
  });

  it('requires CLIENT_ORIGIN for a public server', () => {
    expect(configProblems({ ...production, CLIENT_ORIGIN: undefined })).toHaveLength(1);
  });

  it('parses TRUST_PROXY as a hop count', () => {
    expect(trustProxySetting('1')).toBe(1);
    expect(trustProxySetting('')).toBeUndefined();
  });
});

describe('normalizeCoingeckoId', () => {
  it('accepts slugs and rejects anything that could change a URL', () => {
    expect(normalizeCoingeckoId(' Bitcoin ')).toBe('bitcoin');
    expect(normalizeCoingeckoId('bitcoin&vs_currency=eur')).toBeNull();
    expect(normalizeCoingeckoId('')).toBeNull();
    expect(normalizeCoingeckoId(42)).toBeNull();
  });
});

describe('Google sign-in', () => {
  const identity = { googleId: 'g1', email: 'Ana@Example.com', emailVerified: true };

  it('does not touch an account when the email is unverified', async () => {
    const user = await findOrCreateGoogleUser({ ...identity, emailVerified: false });
    expect(user).toBeNull();
    expect(db.user.update).not.toHaveBeenCalled();
    expect(db.user.create).not.toHaveBeenCalled();
  });

  it('removes the old password when linking', async () => {
    db.user.findUnique
      .mockResolvedValueOnce(null) // by googleId
      .mockResolvedValueOnce({ id: 'u1', passwordHash: 'set-by-someone' });
    await findOrCreateGoogleUser(identity);
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' }, data: { googleId: 'g1', passwordHash: null },
    });
  });
});

describe('requireAuth', () => {
  const request = () => ({ headers: { authorization: `Bearer ${signToken('u1')}` } }) as never;

  it('rejects a valid token whose account was deleted', async () => {
    db.user.findUnique.mockResolvedValue(null);
    const next = vi.fn();
    await requireAuth(request(), {} as never, next);
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 401 });
  });

  it('lets an existing account through', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'u1' });
    const next = vi.fn();
    await requireAuth(request(), {} as never, next);
    expect(next).toHaveBeenCalledWith();
  });
});

describe('account deletion', () => {
  it('deletes plans before the user, so allocations do not block it', async () => {
    db.feedback.findMany.mockResolvedValue([]);
    const order: string[] = [];
    db.dcaPlan.deleteMany.mockImplementation(async () => { order.push('plans'); });
    db.user.delete.mockImplementation(async () => { order.push('user'); });
    await deleteUserAndData('u1');
    expect(order).toEqual(['plans', 'user']);
  });

  it('refuses a wrong password with 400', async () => {
    db.user.findUnique.mockResolvedValue({
      id: 'u1', email: 'ana@example.com', passwordHash: await bcrypt.hash('right-password', 4),
    });
    const next = vi.fn();
    await deleteMe(
      { userId: 'u1', body: { confirmEmail: 'ana@example.com', password: 'wrong' } } as never,
      res() as never, next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
    expect(db.user.delete).not.toHaveBeenCalled();
  });
});

describe('ownership', () => {
  it('refuses a transaction pointing at another user\'s plan', async () => {
    db.asset.findFirst.mockResolvedValue({ id: 'a1' });
    db.dcaPlan.findFirst.mockResolvedValue(null);
    const next = vi.fn();
    await createTransaction({
      userId: 'u1',
      body: {
        assetId: 'a1', dcaPlanId: 'someone-elses', amountUsd: 1, quantity: 1,
        pricePerUnit: 1, purchasedAt: '2026-01-01T00:00:00.000Z',
      },
    } as never, res() as never, next);
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 404 });
    expect(db.transaction.create).not.toHaveBeenCalled();
  });

  it('refuses a goal pointing at another user\'s asset', async () => {
    db.asset.findFirst.mockResolvedValue(null);
    const next = vi.fn();
    await createGoal(
      { userId: 'u1', body: { type: 'ACCUMULATION', name: 'x', assetId: 'someone-elses' } } as never,
      res() as never, next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 404 });
  });
});

describe('shared price ids', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  async function resolve(localMode: string) {
    vi.stubEnv('LOCAL_MODE', localMode);
    vi.resetModules();
    db.asset.findMany.mockResolvedValue([
      { symbol: 'BTC', coingeckoId: 'some-other-coin' },
      { symbol: 'FOO', coingeckoId: 'foo-real' },
      { symbol: 'FOO', coingeckoId: 'foo-fake' },
      { symbol: 'FOO', coingeckoId: 'foo-real' },
    ]);
    const { resolveCoingeckoIds } = await import('../services/priceService');
    return Object.fromEntries(await resolveCoingeckoIds(['BTC', 'FOO']));
  }

  it('does not let one user repoint a built-in symbol on a shared server', async () => {
    expect(await resolve('false')).toEqual({ BTC: 'bitcoin', FOO: 'foo-real' });
  });

  it('keeps the stored id in local mode', async () => {
    expect((await resolve('true')).BTC).toBe('some-other-coin');
  });
});

describe('DCA reminders', () => {
  const plan = (nextPurchaseDate: Date) => ({
    id: 'p1', userId: 'u1', name: 'BTC', frequency: 'WEEKLY' as const,
    intervalDays: null, scheduledTime: '08:00', nextPurchaseDate,
  });

  it('notifies for a due plan and moves it to the next date', async () => {
    db.dcaPlan.findMany.mockResolvedValue([plan(new Date(Date.now() - 60_000))]);
    await checkDcaReminders(7);
    expect(db.notification.create).toHaveBeenCalledTimes(1);
    const next = db.dcaPlan.update.mock.calls[0][0].data.nextPurchaseDate as Date;
    expect(next.getTime()).toBeGreaterThan(Date.now());
  });

  it('moves a long-overdue plan forward without a late reminder', async () => {
    db.dcaPlan.findMany.mockResolvedValue([plan(new Date('2026-01-01T08:00:00Z'))]);
    await checkDcaReminders(7);
    expect(db.notification.create).not.toHaveBeenCalled();
    expect(db.dcaPlan.update).toHaveBeenCalledTimes(1);
  });
});

describe('input bounds', () => {
  it.each([0, -5, 1e12])('ends for a custom interval of %s days', (days) => {
    const next = computeNextPurchaseDate(new Date('2026-01-01'), 'CUSTOM', days);
    expect(Number.isNaN(next.getTime())).toBe(false);
  });

  it('limits simulation ranges', () => {
    const now = Date.UTC(2026, 0, 1);
    expect(parseSimulationRange('0001-01-01', undefined, now)).toBeNull();
    expect(parseSimulationRange('not a date', undefined, now)).toBeNull();
    expect(parseSimulationRange('2024-01-01', '+275760-01-01', now)?.endMs).toBe(now);
  });
});
