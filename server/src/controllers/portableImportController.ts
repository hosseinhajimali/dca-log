import { Response, NextFunction } from 'express';
import { AssetType, DcaFrequency, GoalType, RuleStrategyType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../types';
import { normalizeCoingeckoId } from '../lib/coingecko';

const VALID_ASSET_TYPES  = new Set<string>(['CRYPTO','METAL','STOCK','ETF','OTHER']);
const VALID_FREQUENCIES  = new Set<string>(['DAILY','WEEKLY','BIWEEKLY','MONTHLY','CUSTOM']);
const VALID_GOAL_TYPES        = new Set<string>(['ACCUMULATION','PORTFOLIO_VALUE','INVESTMENT_COMMITMENT']);
const VALID_STRATEGY_TYPES    = new Set<string>(['DRAWDOWN_ATH']);

function toStrategyType(v: unknown): RuleStrategyType {
  const s = String(v ?? '').toUpperCase();
  return (VALID_STRATEGY_TYPES.has(s) ? s : 'DRAWDOWN_ATH') as RuleStrategyType;
}

function toAssetType(v: unknown): AssetType {
  const s = String(v ?? '').toUpperCase();
  return (VALID_ASSET_TYPES.has(s) ? s : 'CRYPTO') as AssetType;
}
function toFrequency(v: unknown): DcaFrequency {
  const s = String(v ?? '').toUpperCase();
  return (VALID_FREQUENCIES.has(s) ? s : 'MONTHLY') as DcaFrequency;
}
function toGoalType(v: unknown): GoalType {
  const s = String(v ?? '').toUpperCase();
  return (VALID_GOAL_TYPES.has(s) ? s : 'ACCUMULATION') as GoalType;
}
function orUndef(v: unknown): string | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  return String(v);
}

// ─── Portable Import (v2 custom export format) ───────────────────────────────
//
// Adds/merges data - does NOT wipe existing records.
// Assets are matched by symbol; missing assets are created.
// Plans, transactions, and goals are always appended as new records.

export async function portableImport(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.userId!;
    const data = req.body;

    if (!data?.version || !String(data.version).startsWith('2')) {
      res.status(400).json({
        success: false,
        error: 'Unsupported format. Only custom export v2 files can be imported.',
      });
      return;
    }

    const counts = { assets: 0, transactions: 0, plans: 0, goals: 0, buyingRuleSets: 0, sellRuleSets: 0 };

    await prisma.$transaction(async (tx) => {
      // ── 1. Build symbol→id map from existing assets ──────────────────────
      const symbolToId = new Map<string, string>();
      const existing = await tx.asset.findMany({ where: { userId } });
      for (const a of existing) symbolToId.set(a.symbol.toUpperCase(), a.id);

      // ── 2. Create any missing assets referenced in the export ─────────────
      const exportedAssets: Record<string, unknown>[] = data.assets ?? [];
      for (const a of exportedAssets) {
        const sym = String(a.symbol).toUpperCase();
        if (symbolToId.has(sym)) continue;
        const created = await tx.asset.create({
          data: {
            userId,
            symbol: sym,
            name:          String(a.name ?? sym),
            assetType:     toAssetType(a.assetType),
            coingeckoId:   normalizeCoingeckoId(a.coingeckoId),
            color:         (a.color as string) ?? null,
            athOverride:   a.athOverride != null ? Number(a.athOverride) : null,
          },
        });
        symbolToId.set(sym, created.id);
        counts.assets++;
      }

      // Helper: resolve a symbol to an asset id (never throws, returns null if missing)
      const resolve = (symbol: string): string | null =>
        symbolToId.get(String(symbol).toUpperCase()) ?? null;

      // ── 3. Import transactions ────────────────────────────────────────────
      const txSections = data.transactions as Record<string, Record<string, unknown>[]> | undefined;
      if (txSections) {
        for (const [symbol, rows] of Object.entries(txSections)) {
          const assetId = resolve(symbol);
          if (!assetId) continue;
          for (const t of rows) {
            await tx.transaction.create({
              data: {
                userId,
                assetId,
                type:         (t.type as string) === 'SELL' ? 'SELL' : 'BUY',
                quantity:     Number(t.quantity) || 0,
                pricePerUnit: Number(t.pricePerUnit) || 0,
                amountUsd:    Number(t.amountUsd) || 0,
                purchasedAt:  new Date(t.date as string),
                exchange:     (t.exchange as string) || null,
                notes:        (t.notes as string) || null,
              },
            });
            counts.transactions++;
          }
        }
      }

      // ── 4. Import plans ───────────────────────────────────────────────────
      const exportedPlans: Record<string, unknown>[] = data.plans ?? [];
      for (const p of exportedPlans) {
        const plan = await tx.dcaPlan.create({
          data: {
            userId,
            name:          (p.name as string) || null,
            frequency:     toFrequency(p.frequency),
            intervalDays:  p.intervalDays != null ? Number(p.intervalDays) : null,
            amountUsd:     Number(p.amountUsd) || 0,
            isActive:      (p.isActive as boolean) ?? true,
            startDate:     p.startDate ? new Date(p.startDate as string) : new Date(),
            endDate:       p.endDate   ? new Date(p.endDate as string)   : null,
            scheduledTime: orUndef(p.scheduledTime),
            notes:         (p.notes as string) || null,
          },
        });

        const allocations = (p.allocations as Record<string, unknown>[]) ?? [];
        for (const alloc of allocations) {
          const assetId = resolve(alloc.symbol as string);
          if (!assetId) continue;
          await tx.planAllocation.create({
            data: { planId: plan.id, assetId, allocationPct: Number(alloc.allocationPct) || 0 },
          });
        }

        counts.plans++;
      }

      // ── 5. Import goals ───────────────────────────────────────────────────
      const exportedGoals: Record<string, unknown>[] = data.goals ?? [];
      for (const g of exportedGoals) {
        const assetId = g.asset ? resolve(g.asset as string) : null;
        await tx.goal.create({
          data: {
            userId,
            name:                 String(g.name || 'Imported goal'),
            type:                 toGoalType(g.type),
            notes:                (g.notes as string) || null,
            assetId,
            targetQty:            g.targetQty            != null ? Number(g.targetQty)            : null,
            targetValue:          g.targetValue          != null ? Number(g.targetValue)          : null,
            targetMonthlyAmount:  g.targetMonthlyAmount  != null ? Number(g.targetMonthlyAmount)  : null,
            startDate:            g.startDate  ? new Date(g.startDate as string)  : null,
            deadline:             g.deadline   ? new Date(g.deadline  as string)  : null,
            isCompleted:          (g.isCompleted as boolean) ?? false,
          },
        });
        counts.goals++;
      }

      // ── 6. Import buying rule sets ────────────────────────────────────────
      const exportedBuyingSets: Record<string, unknown>[] = data.buyingRuleSets ?? [];
      for (const rs of exportedBuyingSets) {
        const created = await tx.buyingRuleSet.create({
          data: {
            userId,
            label:        String(rs.label || 'Imported rule set'),
            strategyType: toStrategyType(rs.strategyType),
            notes:        (rs.notes as string) || null,
          },
        });
        const rows = (rs.rows as Record<string, unknown>[]) ?? [];
        for (const row of rows) {
          await tx.buyingRuleSetRow.create({
            data: {
              ruleSetId:  created.id,
              params:     (row.params as object) ?? {},
              multiplier: Number(row.multiplier) || 1,
              sortOrder:  Number(row.sortOrder) || 0,
            },
          });
        }
        counts.buyingRuleSets++;
      }

      // ── 7. Import sell rule sets ──────────────────────────────────────────
      const exportedSellSets: Record<string, unknown>[] = data.sellRuleSets ?? [];
      for (const rs of exportedSellSets) {
        const created = await tx.sellRuleSet.create({
          data: {
            userId,
            label:        String(rs.label || 'Imported rule set'),
            strategyType: toStrategyType(rs.strategyType),
            notes:        (rs.notes as string) || null,
          },
        });
        const rows = (rs.rows as Record<string, unknown>[]) ?? [];
        for (const row of rows) {
          await tx.sellRuleSetRow.create({
            data: {
              ruleSetId:      created.id,
              params:         (row.params as object) ?? {},
              sellAmount:     Number(row.sellAmount) || 0,
              sellAmountType: (row.sellAmountType as 'USD' | 'PCT') === 'USD' ? 'USD' : 'PCT',
              sortOrder:      Number(row.sortOrder) || 0,
            },
          });
        }
        counts.sellRuleSets++;
      }
    // Rows are inserted one by one: the 5 s default is too short on a hosted database.
    }, { maxWait: 10_000, timeout: 60_000 });

    res.json({ success: true, data: { imported: counts } });
  } catch (err) {
    next(err);
  }
}
