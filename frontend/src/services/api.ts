import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('qw_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear stale token if unauthorized on protected calls
      const hadToken = Boolean(localStorage.getItem('qw_token'));
      if (hadToken && !error.config?.url?.includes('/auth/login')) {
        localStorage.removeItem('qw_token');
        localStorage.removeItem('qw_user');
      }
    }
    return Promise.reject(error);
  }
);
