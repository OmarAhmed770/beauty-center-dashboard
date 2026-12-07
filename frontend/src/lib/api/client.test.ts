import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("same-origin Demo API configuration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", "/");
    vi.stubEnv("VITE_DEMO_READ_ONLY", "true");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses relative API paths, including query parameters, without the development localhost fallback", async () => {
    const { apiBaseUrl, apiClient } = await import("./client");
    expect(apiBaseUrl).toBe("");
    expect(apiClient.getUri({ url: "/api/v1/invoices", params: { page: 0 } })).toBe("/api/v1/invoices?page=0");
  });

  it("keeps configured hosted API origins unchanged", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://demo-api.example.invalid/");
    const { apiClient } = await import("./client");
    expect(apiClient.getUri({ url: "/api/v1/setup/status" })).toBe("https://demo-api.example.invalid/api/v1/setup/status");
  });

  it("allows login through the same-origin adapter but rejects writes before sending them", async () => {
    const { apiClient } = await import("./client");
    const adapter = vi.fn(async (config) => ({ data: {}, status: 200, statusText: "OK", headers: {}, config }));
    await apiClient.post("/api/v1/auth/login", { username: "test", password: "test-only" }, { adapter });
    expect(adapter).toHaveBeenCalledTimes(1);
    await expect(apiClient.post("/api/v1/invoices/quick-orders", {}, { adapter })).rejects.toMatchObject({ code: "DEMO_READ_ONLY" });
    expect(adapter).toHaveBeenCalledTimes(1);
  });
});
