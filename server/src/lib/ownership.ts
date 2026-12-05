import { prisma } from './prisma';
import { AppError } from '../middleware/errorHandler';

// Guards for ids supplied by the client: a record may only point at rows that
// belong to the same user.

export async function assertOwnsAsset(userId: string, assetId: unknown): Promise<void> {
  const asset = typeof assetId === 'string'
    ? await prisma.asset.findFirst({ where: { id: assetId, userId }, select: { id: true } })
    : null;
  if (!asset) throw new AppError(404, 'Asset not found');
}

export async function assertOwnsPlan(userId: string, planId: unknown): Promise<void> {
  const plan = typeof planId === 'string'
    ? await prisma.dcaPlan.findFirst({ where: { id: planId, userId }, select: { id: true } })
    : null;
  if (!plan) throw new AppError(404, 'Plan not found');
}
