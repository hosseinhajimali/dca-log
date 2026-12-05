import { z } from 'zod';

const amount = z.preprocess((v) => (v === '' ? null : v), z.union([z.null(), z.coerce.number().finite().min(0)]));
const date = z.union([z.null(), z.literal(''), z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date')]);

const fields = {
  name: z.string().trim().min(1).max(200),
  notes: z.string().max(5000).nullable(),
  assetId: z.string().max(100).nullable(),
  targetQty: amount,
  targetValue: amount,
  targetMonthlyAmount: amount,
  startDate: date,
  deadline: date,
};

export const createGoalSchema = z.object(fields).partial().extend({
  type: z.enum(['ACCUMULATION', 'PORTFOLIO_VALUE', 'INVESTMENT_COMMITMENT']),
  name: fields.name,
});

export const updateGoalSchema = z.object({ ...fields, isCompleted: z.boolean() }).partial();
