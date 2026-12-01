import axios from 'axios';
import { getServerUrl } from './network';

const serverBaseUrl =
  typeof window === 'undefined'
    ? process.env.INTERNAL_SERVER_URL || getServerUrl()
    : getServerUrl();

const axiosInstance = axios.create({
  baseURL: serverBaseUrl,
  withCredentials: true,
});

let refreshing = false;
let refreshSubscribers: (() => void)[] = [];

const handleLogout = () => {
  if (window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
};

// Handle adding new access token to the queued requests
const subscribeTokenRefresh = (callback: () => void) => {
  refreshSubscribers.push(callback);
};

const onRefreshSuccess = () => {
  refreshSubscribers.forEach((callback) => callback());
  refreshSubscribers = [];
};

// Handling api requests

axiosInstance.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      config.baseURL = getServerUrl();
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Handle expired token and refresh logic

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    console.log(
      `[Axios Response Interceptor] Error received: status ${status}`,
      error.config?.url,
    );

    if (status === 401 && !originalRequest._retry) {
      if (refreshing) {
        console.log(
          '[Axios] Refresh already in progress. Queuing request:',
          originalRequest.url,
        );
        return new Promise((resolve) => {
          subscribeTokenRefresh(() => resolve(axiosInstance(originalRequest)));
        });
      }
      originalRequest._retry = true;
      refreshing = true;

      const refreshUrl = `${getServerUrl()}/auth/refresh-token`;
      console.log('[Axios] Attempting to refresh token at:', refreshUrl);

      try {
        await axios.post(
          refreshUrl,
          { role: 'seller' },
          { withCredentials: true },
        );
        console.log(
          '[Axios] Token refreshed successfully! Retrying original request...',
        );
        refreshing = false;
        onRefreshSuccess();
        return axiosInstance(originalRequest);
      } catch (refreshErr) {
        console.error('[Axios] Token refresh failed:', refreshErr);
        refreshing = false;
        refreshSubscribers = [];
        handleLogout();
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  },
);

export default axiosInstance;
