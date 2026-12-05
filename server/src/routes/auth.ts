import { Router, Request, Response, NextFunction } from 'express';
import { startOAuthState, finishOAuthState } from '../lib/oauthState';
import rateLimit from 'express-rate-limit';
import passport, { googleEnabled } from '../services/passport';
import { register, login, getMe, updateMe, changePassword, deleteMe, getAuthConfig, localSession } from '../controllers/authController';
import { requireAuth } from '../middleware/auth';
import { CLIENT_ORIGIN } from '../lib/config';

const router = Router();

// Max 10 attempts per IP per 15 minutes, counted separately for sign-in and for
// the signed-in actions that check a password.
const createAuthLimiter = () => rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many attempts, please try again later' },
});
const authLimiter = createAuthLimiter();
const accountLimiter = createAuthLimiter();

// Public config + local-mode auto session (no auth required)
router.get('/config', getAuthConfig);
router.post('/local-session', localSession);

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.get('/me', requireAuth, getMe);
router.patch('/me', requireAuth, updateMe);
router.delete('/me', accountLimiter, requireAuth, deleteMe);
router.post('/change-password', accountLimiter, requireAuth, changePassword);

// ── Google OAuth (only when configured) ─────────────────────────────────────
if (googleEnabled) {
  router.get('/google', (req: Request, res: Response, next: NextFunction) => {
    const state = startOAuthState(req, res);
    if (!state) return res.redirect(`${CLIENT_ORIGIN}/login?error=google_failed`);
    passport.authenticate('google', { scope: ['profile', 'email'], session: false, state })(req, res, next);
  });

  router.get(
    '/google/callback',
    (req: Request, res: Response, next: NextFunction) => {
      const clientNonce = finishOAuthState(req, res);
      if (!clientNonce) return res.redirect(`${CLIENT_ORIGIN}/login?error=google_failed`);
      res.locals.clientNonce = clientNonce;
      next();
    },
    passport.authenticate('google', { session: false, failureRedirect: `${CLIENT_ORIGIN}/login?error=google_failed` }),
    (req: Request, res: Response) => {
      const { token } = req.user as { userId: string; token: string };
      // In the fragment, the token never reaches server logs or Referer headers.
      res.redirect(`${CLIENT_ORIGIN}/auth/callback#token=${token}&cn=${res.locals.clientNonce}`);
    }
  );
} else {
  // Not configured: respond clearly instead of 404 / crashing.
  router.get('/google', (_req: Request, res: Response) => {
    res.redirect(`${CLIENT_ORIGIN}/login?error=google_disabled`);
  });
}

export default router;
