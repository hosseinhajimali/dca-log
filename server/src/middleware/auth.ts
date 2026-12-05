import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthRequest } from '../types';
import { AppError } from './errorHandler';
import { prisma } from '../lib/prisma';

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_in_production';

export async function requireAuth(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return next(new AppError(401, 'No token provided'));
  }

  const token = authHeader.split(' ')[1];

  let userId: string | undefined;
  try {
    userId = (jwt.verify(token, JWT_SECRET) as { userId?: string }).userId;
  } catch {
    return next(new AppError(401, 'Invalid or expired token'));
  }
  if (!userId) return next(new AppError(401, 'Invalid or expired token'));

  // A token stays valid for days, so check that its account still exists.
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) return next(new AppError(401, 'Account no longer exists'));
  } catch (err) {
    return next(err);
  }

  req.userId = userId;
  next();
}

export async function requireAdmin(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  if (!req.userId) return next(new AppError(401, 'Not authenticated'));

  const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { isAdmin: true } });

  if (!user?.isAdmin) return next(new AppError(403, 'Admin access required'));
  next();
}

export function signToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, {
    expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as jwt.SignOptions['expiresIn'],
  });
}
