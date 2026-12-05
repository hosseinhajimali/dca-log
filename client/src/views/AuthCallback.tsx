'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from '@/store/useStore';
import { queryClient } from '@/lib/queryClient';
import { api } from '@/lib/api';
import { ApiResponse, User } from '@/types';

export default function AuthCallback() {
  const router = useRouter();
  const { setAuth } = useStore();
  const ran = useRef(false);

  useEffect(() => {
    // Strict-mode guard, only run once
    if (ran.current) return;
    ran.current = true;

    // The server puts the token in the fragment so it never leaves the browser.
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const token = fragment.get('token');
    const nonce = sessionStorage.getItem('dcalog_oauth_nonce');
    sessionStorage.removeItem('dcalog_oauth_nonce');
    const error = new URLSearchParams(window.location.search).get('error');
    // Drop it from the address bar and history.
    if (token) window.history.replaceState(null, '', window.location.pathname);

    if (error || !token || !nonce || fragment.get('cn') !== nonce) {
      router.replace('/login?error=' + encodeURIComponent(error || 'auth_failed'));
      return;
    }

    // Temporarily store so the axios interceptor can attach it
    localStorage.setItem('dcalog_token', token);

    api
      .get<ApiResponse<User>>('/auth/me')
      .then(res => {
        queryClient.clear();
        setAuth(res.data.data, token);
        router.replace('/app');
      })
      .catch(() => {
        localStorage.removeItem('dcalog_token');
        router.replace('/login?error=auth_failed');
      });
  }, []);

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center gap-3">
      <div className="w-6 h-6 border-2 border-brand-400 border-t-transparent rounded-full animate-spin" />
      <p className="text-sm text-gray-500">Signing you in…</p>
    </div>
  );
}
