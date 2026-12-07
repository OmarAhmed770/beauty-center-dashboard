import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DailyClosingPage } from "@/features/closing/daily-closing-page";
import { LocaleProvider } from "@/features/locale/locale-context";

const mocks = vi.hoisted(() => ({ preview: vi.fn(), stored: vi.fn(), close: vi.fn(), print: vi.fn() }));
vi.mock("@/features/auth/auth-context", () => ({ useAuth: () => ({ hasAnyRole: () => true }) }));
vi.mock("@/features/business/currency-context", () => ({ useBusinessProfile: () => ({ profile: { logoDataUrl: "data:image/png;base64,AAAA" } }) }));
vi.mock("@/features/closing/api", () => ({ closingKeys: { preview: (date: string) => ["preview", date], stored: (date: string) => ["stored", date] }, getDailyClosingPreview: mocks.preview, getStoredDailyClosing: mocks.stored, closeDaily: mocks.close, reopenDaily: vi.fn() }));
vi.mock("@/features/closing/daily-closing-slip", () => ({ printDailyClosingSlip: mocks.print }));
vi.mock("@/features/reports/financial-summary-view", () => ({ FinancialSummaryView: () => <p>معاينة حية</p> }));
vi.mock("@/features/closing/daily-closing-report-view", () => ({ DailyClosingReportView: () => <p>الإقفال المحفوظ</p> }));
const saved = { id: 1, status: "CLOSED", closedAt: "2026-11-28T20:00:00", netSales: 600, netAfterSalaries: 450 };

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LocaleProvider><DailyClosingPage /></LocaleProvider></QueryClientProvider>);
}

describe("طباعة الإقفال بعد الحفظ", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.preview.mockResolvedValue({ status: "OPEN", liveFinancials: { expectedCashBalance: 0, netSales: 9999 } });
    mocks.stored.mockResolvedValue(null);
    mocks.close.mockImplementation(async () => { mocks.stored.mockResolvedValue(saved); mocks.preview.mockResolvedValue({ status: "CLOSED", liveFinancials: { expectedCashBalance: 0 } }); return saved; });
    mocks.print.mockResolvedValue(undefined);
  });

  it("يطبع نتيجة الحفظ مرة واحدة ويعيد طباعة نفس اللقطة، وليس المعاينة", async () => {
    const user = userEvent.setup(); renderPage();
    const cash = await screen.findByLabelText(/النقدية الفعلية/);
    expect(screen.queryByRole("button", { name: "إيصال حراري" })).toBeNull();
    await user.type(cash, "0");
    await user.click(screen.getByRole("button", { name: "إغلاق اليوم" }));
    await user.click(screen.getByRole("button", { name: "تأكيد الإغلاق" }));
    await waitFor(() => expect(mocks.print).toHaveBeenCalledExactlyOnceWith(saved, "data:image/png;base64,AAAA"));
    await user.click(await screen.findByRole("button", { name: "إيصال حراري" }));
    expect(mocks.print).toHaveBeenCalledTimes(2);
    expect(mocks.print.mock.calls[1][0]).toEqual(saved);
    expect(mocks.close).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "طباعة A4" })).toBeInTheDocument();
  });

  it("فشل الطباعة لا يلغي الإقفال أو يعيد طلب حفظه", async () => {
    mocks.print.mockRejectedValue(new Error("Printer unavailable"));
    const user = userEvent.setup(); renderPage();
    await user.type(await screen.findByLabelText(/النقدية الفعلية/), "0");
    await user.click(screen.getByRole("button", { name: "إغلاق اليوم" }));
    await user.click(screen.getByRole("button", { name: "تأكيد الإغلاق" }));
    expect(await screen.findByText(/الإقفال محفوظ، لكن الطباعة لم تفتح/)).toBeInTheDocument();
    expect(mocks.close).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("button", { name: "إيصال حراري" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "إغلاق اليوم" })).toBeNull();
  });
});
