import axios, { type InternalAxiosRequestConfig } from "axios";

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

const configuredBase = import.meta.env.VITE_API_BASE_URL;
const baseURL =
  configuredBase !== undefined
    ? configuredBase
    : import.meta.env.DEV
      ? "http://localhost:5000"
      : "";

const NON_RETRY_AUTH_PATHS = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/logout",
  "/api/auth/refresh"
];

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

export const setSessionExpiredHandler = (handler: (() => void) | null) => {
  sessionExpiredHandler = handler;
};

export const api = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15_000
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

async function refresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = api
      .post("/api/auth/refresh", {})
      .then(({ data }) => {
        const nextToken = data.data.accessToken as string;
        setAccessToken(nextToken);
        return nextToken;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const url = request?.url || "";
    const skipRefresh = NON_RETRY_AUTH_PATHS.some((path) => url.includes(path));

    if (error.response?.status === 401 && request && !request._retried && !skipRefresh) {
      request._retried = true;
      const token = await refresh();
      if (token) {
        request.headers.Authorization = `Bearer ${token}`;
        return api(request);
      }
      sessionExpiredHandler?.();
    }

    return Promise.reject(error);
  }
);

export const unwrap = <T,>(response: { data: { data: T } }) => response.data.data;
export { refresh };
