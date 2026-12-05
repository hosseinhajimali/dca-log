import { prisma } from './prisma';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// New accounts are stored in lowercase. The second lookup keeps accounts that
// were created with capital letters able to sign in.
export async function findUserByEmail(email: string) {
  const trimmed = email.trim();
  const normalized = normalizeEmail(trimmed);
  const user = await prisma.user.findUnique({ where: { email: normalized } });
  if (user || trimmed === normalized) return user;
  return prisma.user.findUnique({ where: { email: trimmed } });
}

export async function deleteUserAndData(userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Feedback would otherwise survive with its text, and admins hold copies of it.
    const feedbacks = await tx.feedback.findMany({ where: { userId }, select: { id: true } });
    for (const { id } of feedbacks) {
      await tx.notification.deleteMany({
        where: { type: 'NEW_FEEDBACK', metadata: { path: ['feedbackId'], equals: id } },
      });
    }
    await tx.feedback.deleteMany({ where: { userId } });

    // Plan allocations block asset deletion, so plans (which cascade to their
    // allocations) have to go before the user cascade reaches the assets.
    await tx.dcaPlan.deleteMany({ where: { userId } });
    await tx.user.delete({ where: { id: userId } });
  });
}
