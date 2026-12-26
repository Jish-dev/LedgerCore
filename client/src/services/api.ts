import axios from 'axios';

const apiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, '');

export const api = axios.create({
  baseURL: apiUrl ? `${apiUrl}/api` : '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('erp_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: { message?: string; details?: unknown }; message?: string }
      | undefined;
    if (data?.error?.message) return data.error.message;
    if (data?.message) return data.message;
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return 'Unexpected error occurred';
}

