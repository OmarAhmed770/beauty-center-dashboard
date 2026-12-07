export const demoMode = import.meta.env.VITE_DEMO_MODE === "true";
export const demoReadOnly = demoMode || import.meta.env.VITE_DEMO_READ_ONLY === "true";
export const demoReadOnlyMessage = "هذه نسخة تجريبية، الحفظ معطّل";

export function isDemoWrite(method = "get", url = "", data?: unknown) {
  if (demoMode) return !["get", "head", "options"].includes(method.toLowerCase());
  if (method.toLowerCase() === "post" && url === "/api/v1/hair-configurations/preview"
    && data && typeof data === "object" && !Array.isArray(data)
    && Object.entries(data).every(([key, value]) => value === undefined || ["configurationId", "quantity", "discountId"].includes(key))) {
    return false;
  }
  return !["get", "head", "options"].includes(method.toLowerCase())
    && !(method.toLowerCase() === "post" && url === "/api/v1/auth/login");
}
