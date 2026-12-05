import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useStore } from '@/store/useStore';
import { queryClient } from '@/lib/queryClient';
import { ApiResponse, AuthResponse, User } from '@/types';

export function useLogin() {
  const { setAuth } = useStore();
  const router = useRouter();

  return useMutation({
    mutationFn: async (data: { email: string; password: string }) => {
      const res = await api.post<ApiResponse<AuthResponse>>('/auth/login', data);
      return res.data.data;
    },
    onSuccess: ({ user, token }) => {
      queryClient.clear(); // wipe any stale cache before loading new user's data
      setAuth(user, token);
      router.push('/app');
    },
  });
}

export function useRegister() {
  const { setAuth } = useStore();
  const router = useRouter();

  return useMutation({
    mutationFn: async (data: { email: string; password: string; name?: string }) => {
      const res = await api.post<ApiResponse<AuthResponse>>('/auth/register', data);
      return res.data.data;
    },
    onSuccess: ({ user, token }) => {
      queryClient.clear(); // wipe any stale cache before loading new user's data
      setAuth(user, token);
      router.push('/app');
    },
  });
}

export function useUpdateProfile() {
  const { setUser } = useStore();
  return useMutation({
    mutationFn: async (data: { name?: string; avatar?: string | null; monthlyDisposableIncome?: number | null }) => {
      const res = await api.patch<ApiResponse<User>>('/auth/me', data);
      return res.data.data;
    },
    onSuccess: (user) => setUser(user),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: async (data: { currentPassword: string; newPassword: string }) => {
      await api.post('/auth/change-password', data);
    },
  });
}

export function useDeleteAccount() {
  const logout = useStore((s) => s.logout);
  const router = useRouter();

  return useMutation({
    mutationFn: async (data: { confirmEmail: string; password?: string }) => {
      await api.delete('/auth/me', { data });
    },
    onSuccess: () => {
      logout();
      router.replace('/login');
    },
  });
}
