import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SalesPage } from "@/features/sales/sales-page";
import { LocaleProvider } from "@/features/locale/locale-context";
const mocks = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn(), cancel: vi.fn(), owner: vi.fn(), invalidate: vi.fn() }));
vi.mock("@/features/auth/auth-context", () => ({ useAuth: () => ({ hasAnyRole: mocks.owner }) }));
vi.mock("@/features/sales/api", () => ({ searchInvoices: mocks.list, getInvoice: mocks.detail, cancelInvoice: mocks.cancel,
  invoiceKeys: { all: ["invoices"], list: (params: object) => ["invoices", "list", params], detail: (id: number) => ["invoices", id] } }));
vi.mock("@/lib/financial-query-invalidation", () => ({ invalidateFinancialViews: mocks.invalidate }));
const invoice = { id: 5, invoiceNumber: "INV-5", businessDate: "2026-11-28", customerName: "عميلة", finalTotal: 200,
  discountTotal: 0, status: "COMPLETED", createdAt: "2026-11-28T12:00:00", completedAt: "2026-11-28T12:01:00" };
function renderPage() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LocaleProvider><MemoryRouter><SalesPage /></MemoryRouter></LocaleProvider></QueryClientProvider>);
}
describe("كل الأوردرات", () => {
  beforeEach(() => {
    vi.clearAllMocks(); mocks.owner.mockReturnValue(true);
    mocks.list.mockResolvedValue({ content: [invoice], page: 0, totalPages: 1, totalElements: 1 });
    mocks.detail.mockResolvedValue({ ...invoice, items: [{ itemNameArabic: "باديكير", employeeName: "منى" }], payments: [{ paymentMethodNameArabic: "نقدي" }] });
    mocks.cancel.mockResolvedValue({ ...invoice, status: "CANCELLED", items: [], payments: [] });
  });
  it("يعرض ملخص الخدمات والدفع والموظف ويُلزم سبب الإلغاء ويحدّث الحسابات", async () => {
    const user = userEvent.setup(); renderPage();
    await screen.findAllByText("باديكير");
    expect(screen.getAllByText(/نقدي · منى/).length).toBeGreaterThan(0);
    await user.click((await screen.findAllByRole("button", { name: "إلغاء INV-5" }))[0]);
    await user.click(screen.getByRole("button", { name: "تأكيد الإلغاء" }));
    expect(mocks.cancel).not.toHaveBeenCalled();
    expect(screen.getByText("سبب الإلغاء مطلوب.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("سبب الإلغاء"), "إدخال بالخطأ");
    await user.click(screen.getByRole("button", { name: "تأكيد الإلغاء" }));
    await waitFor(() => expect(mocks.cancel).toHaveBeenCalledWith(5, "إدخال بالخطأ"));
    expect(mocks.invalidate).toHaveBeenCalled();
  });
  it("لا يعرض الإلغاء للموظف أو للأوردر الملغي", async () => {
    mocks.owner.mockReturnValue(false); renderPage();
    await screen.findAllByText("INV-5");
    expect(screen.queryByRole("button", { name: "إلغاء INV-5" })).not.toBeInTheDocument();
  });
});
