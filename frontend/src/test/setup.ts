import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

vi.mock("@/lib/business-day", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/business-day")>(),
  useBusinessDate: () => "2026-11-20",
}));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
});
