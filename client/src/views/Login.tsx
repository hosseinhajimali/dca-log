'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLogin, useRegister } from '@/hooks/useAuth';
import { useStore } from '@/store/useStore';
import { api } from '@/lib/api';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 flex-shrink-0" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

const ERROR_MESSAGES: Record<string, string> = {
  google_failed: 'Google sign-in failed. Please try again.',
  google_disabled: 'Google sign-in is not configured on this server.',
  auth_failed: 'Authentication failed. Please try again.',
};

export default function Login() {
  const token = useStore((s) => s.token);
  const setAuth = useStore((s) => s.setAuth);
  const theme = useStore((s) => s.theme);
  const isLight = theme === 'light' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches);
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [oauthError, setOauthError] = useState<string | null>(null);
  // While true, hide the login form: we may auto-enter in local mode.
  const [checkingLocal, setCheckingLocal] = useState(true);
  // Whether this server has Google sign-in configured.
  const [googleEnabled, setGoogleEnabled] = useState(false);

  // Redirect if already logged in
  useEffect(() => {
    if (token) router.replace('/app');
  }, [token, router]);

  // Local/single-user mode: skip login and auto-enter the app.
  useEffect(() => {
    let active = true;
    (async () => {
      if (token) { setCheckingLocal(false); return; }
      try {
        const cfg = await api.get('/auth/config');
        if (active) setGoogleEnabled(Boolean(cfg.data?.data?.googleEnabled));
        if (active && cfg.data?.data?.localMode) {
          const res = await api.post('/auth/local-session');
          const { user, token: localToken } = res.data.data;
          setAuth(user, localToken);
          router.replace('/app');
          return;
        }
      } catch {
        // No config or request failed: fall back to the normal login form.
      }
      if (active) setCheckingLocal(false);
    })();
    return () => { active = false; };
  }, [token, setAuth, router]);

  // Read OAuth error from URL
  useEffect(() => {
    const urlError = new URLSearchParams(window.location.search).get('error');
    if (urlError) setOauthError(ERROR_MESSAGES[urlError] ?? 'Sign-in failed. Please try again.');
  }, []);

  const login = useLogin();
  const register = useRegister();
  const mutation = mode === 'login' ? login : register;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      login.mutate({ email, password });
    } else {
      register.mutate({ email, password, name });
    }
  };

  const handleGoogleSignIn = () => {
    // Must go directly to Express, Next.js proxy can't handle OAuth redirect chain
    // In production without a separate API URL, the API is served from this origin.
    const apiUrl = process.env.NEXT_PUBLIC_API_URL
      || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3001');
    // Remembered for this tab, so the callback page only accepts our own sign-in.
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('dcalog_oauth_nonce', nonce);
    window.location.href = `${apiUrl}/api/auth/google?cn=${nonce}`;
  };

  // Don't flash the login form while we check for local mode or while redirecting.
  if (checkingLocal || token) return null;

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      <PublicNavbar />

      <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-xl space-y-5">

          {/* Google button (only when configured on the server) */}
          {googleEnabled && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-2.5 bg-white hover:bg-gray-100 active:bg-gray-200 text-gray-800 font-medium text-sm py-2.5 rounded-lg transition-colors"
              >
                <GoogleIcon />
                Continue with Google
              </button>

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-gray-800" />
                <span className="text-xs text-gray-600">or</span>
                <div className="flex-1 h-px bg-gray-800" />
              </div>
            </>
          )}

          {/* Tab toggle */}
          <div className="flex rounded-lg bg-gray-800 p-1">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  mode === m ? 'bg-gray-700 text-gray-100' : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                {m === 'login' ? 'Sign in' : 'Register'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs text-gray-400 mb-1.5">Name (optional)</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Hossein"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-brand-500 transition-colors"
              />
            </div>

            {/* Errors */}
            {(mutation.isError || oauthError) && (
              <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                {oauthError ||
                  (mutation.error as { response?: { data?: { error?: string } } })?.response?.data?.error ||
                  'Something went wrong'}
              </p>
            )}

            <button
              type="submit"
              disabled={mutation.isPending}
              className="w-full bg-brand-600 hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors text-sm"
            >
              {mutation.isPending ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>
        </div>
      </div>
      </div>

      <PublicFooter />
    </div>
  );
}
