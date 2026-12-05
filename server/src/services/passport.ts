import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { signToken } from '../middleware/auth';
import { findOrCreateGoogleUser } from './googleAccount';

const CALLBACK_URL =
  process.env.GOOGLE_CALLBACK_URL ||
  'http://localhost:3001/api/auth/google/callback';

// Google login is optional. Only register the strategy when credentials are
// present, otherwise the OAuth2Strategy constructor throws and crashes boot.
export const googleEnabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

if (googleEnabled) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        callbackURL: CALLBACK_URL,
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) return done(null, false);

          const verified = profile._json?.email_verified ?? profile.emails?.[0]?.verified;
          const user = await findOrCreateGoogleUser({
            googleId: profile.id,
            email,
            emailVerified: String(verified) === 'true',
            name: profile.displayName,
          });
          // `false` sends the browser to failureRedirect instead of a raw error.
          if (!user) return done(null, false);

          return done(null, { userId: user.id, token: signToken(user.id, user.passwordHash) });
        } catch (err) {
          return done(err as Error);
        }
      }
    )
  );
}

export default passport;
