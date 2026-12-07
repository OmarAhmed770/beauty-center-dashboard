import axios from "axios";
import { clearAccessToken, readAccessToken } from "@/lib/auth-token";
import { ApiClientError } from "@/lib/api/errors";
import { demoMode, demoReadOnly, demoReadOnlyMessage, isDemoWrite } from "@/lib/demo-mode";

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();

export const apiBaseUrl = (configuredBaseUrl || (import.meta.env.DEV ? "http://localhost:8080" : window.location.origin)).replace(/\/$/, "");

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  timeout: 15_000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  if (demoReadOnly && isDemoWrite(config.method, config.url, config.data)) {
    if (demoMode) window.dispatchEvent(new Event("demo:write"));
    throw new ApiClientError(demoReadOnlyMessage, { status: 403, code: "DEMO_READ_ONLY" });
  }
  const token = readAccessToken();
  if (!demoMode && token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let checking: { token: string; result: Promise<boolean> } | undefined;
function rejectedBySessionEndpoint(token: string) {
  if (checking?.token === token) return checking.result;
  // Use plain axios: a failed verification must not recursively trigger this interceptor.
  const result = axios.get("/api/v1/auth/me", {
    baseURL: apiBaseUrl, timeout: 15_000, headers: { Authorization: `Bearer ${token}` },
  }).then(() => false, (e: unknown) => axios.isAxiosError(e) && e.response?.status === 401)
    .finally(() => { if (checking?.token === token) checking = undefined; });
  checking = { token, result };
  return result;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    const token = readAccessToken();
    if (token && axios.isAxiosError(error) && error.response?.status === 401 &&
        error.config?.headers?.Authorization === `Bearer ${token}` &&
        (error.config.url === "/api/v1/auth/me" || await rejectedBySessionEndpoint(token)) &&
        readAccessToken() === token) {
      clearAccessToken();
      window.dispatchEvent(new CustomEvent("beauty-center:unauthorized"));
    }
    return Promise.reject(error);
  },
);
