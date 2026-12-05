import { prisma } from '../lib/prisma';
import { findUserByEmail, normalizeEmail } from '../lib/users';

export interface GoogleIdentity {
  googleId: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

// Returns the account to sign in, or null when the identity cannot be trusted.
export async function findOrCreateGoogleUser(identity: GoogleIdentity) {
  // 1. Returning Google user
  const byGoogleId = await prisma.user.findUnique({ where: { googleId: identity.googleId } });
  if (byGoogleId) return byGoogleId;

  // An unverified address proves nothing about who owns an existing account.
  if (!identity.emailVerified) return null;

  // 2. Link to the account with the same email. Registration does not verify
  // addresses, so whoever set that password may not own the mailbox: Google has
  // now proved ownership, and the password is removed.
  const existing = await findUserByEmail(identity.email);
  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: { googleId: identity.googleId, passwordHash: null },
    });
  }

  // 3. Brand new user. The Google photo is not copied, the user picks an avatar.
  return prisma.user.create({
    data: {
      email: normalizeEmail(identity.email),
      googleId: identity.googleId,
      name: identity.name || undefined,
    },
  });
}
