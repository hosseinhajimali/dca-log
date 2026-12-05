import { randomBytes } from 'crypto';
import { Request, Response } from 'express';

const COOKIE = 'dcalog_oauth';
const NONCE = /^[a-f0-9]{32}$/;

// `state` is checked against a cookie on return. The client's own nonce travels
// inside it, so the web app can reject sign-in links it did not ask for.
export function startOAuthState(req: Request, res: Response): string | null {
  const client = String(req.query.cn ?? '');
  if (!NONCE.test(client)) return null;
  const state = `${randomBytes(16).toString('hex')}.${client}`;
  res.cookie(COOKIE, state, {
    httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/api/auth', maxAge: 10 * 60_000,
  });
  return state;
}

export function finishOAuthState(req: Request, res: Response): string | null {
  const cookie = (req.headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  res.clearCookie(COOKIE, { path: '/api/auth' });
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  return cookie && cookie === state ? state.split('.')[1] : null;
}
