import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
export const TOKEN_STORAGE_KEY = 'vaiper_admin_token';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      typeof window !== 'undefined' &&
      window.location.pathname.startsWith('/admin') &&
      window.location.pathname !== '/admin/login'
    ) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.location.href = '/admin/login';
    }
    return Promise.reject(error);
  }
);

export const uploadMedia = async (file, bucket = 'produtos') => {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post(`/media/upload?bucket=${encodeURIComponent(bucket)}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.url;
};

export const getOrderStreamUrl = () => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const base = API_BASE_URL.replace(/\/$/, '');
  return token ? `${base}/admin/orders/stream?token=${encodeURIComponent(token)}` : `${base}/admin/orders/stream`;
};

export default api;
