import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PayrollPage } from "@/features/employees/payroll-page";
import { LocaleProvider } from "@/features/locale/locale-context";

const mocks = vi.hoisted(() => ({ employees: vi.fn(), history: vi.fn(), preview: vi.fn(), pay: vi.fn(), invalidate: vi.fn() }));
vi.mock("@/features/employees/payroll-api", () => ({ payrollKeys: { all: ["payroll"] }, getPayrollEmployees: mocks.employees,
  getSalaryHistory: mocks.history, previewSalary: mocks.preview, paySalary: mocks.pay }));
vi.mock("@/lib/financial-query-invalidation", () => ({ invalidateFinancialViews: mocks.invalidate }));
const row = {
  employee: { id: 1, name: "منى", payType: "DAILY", payRate: 100, defaultDailyWage: 100 },
  periodFrom: "2026-11-20", periodTo: "2026-11-20", presentDays: 3, absentDays: 0, unmarkedDays: 4,
  alreadyPaidDays: 0, gross: 300, absenceDeduction: 0, finalAmount: 300, overlappingPayment: false,
  legacyPaymentsPresent: false, lastPaymentAt: null, correctionRequired: null,
};
function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LocaleProvider><MemoryRouter><PayrollPage /></MemoryRouter></LocaleProvider></QueryClientProvider>);
}
describe("صرف المرتبات", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.employees.mockResolvedValue([row]); mocks.preview.mockResolvedValue(row);
    mocks.history.mockResolvedValue({ content: [], page: 0, totalPages: 0, totalElements: 0 });
    mocks.pay.mockResolvedValue({ id: 9 }); mocks.invalidate.mockResolvedValue(undefined);
  });
  it("يعرض الأيام غير المسجلة ويسجل صرفًا واحدًا بالمبلغ المحسوب دون إنشاء مصروف", async () => {
    const user = userEvent.setup(); renderPage();
    await user.click(await screen.findByRole("button", { name: "صرف مرتب منى" }));
    await screen.findByText("4 أيام بدون تسجيل؛ لم تُحسب غيابًا.");
    let resolve!: (value: object) => void;
    mocks.pay.mockImplementation(() => new Promise((done) => { resolve = done; }));
    const save = screen.getByRole("button", { name: "تأكيد الصرف النقدي" });
    await user.dblClick(save);
    expect(mocks.pay).toHaveBeenCalledTimes(1);
    expect(save).toBeDisabled();
    expect(mocks.pay).toHaveBeenCalledWith(expect.objectContaining({ employeeId: 1, confirmOverlap: false, clientRequestId: expect.any(String) }));
    expect(mocks.pay.mock.calls[0][0]).not.toHaveProperty("amount");
    resolve({ id: 9 });
    expect(await screen.findByRole("status")).toHaveTextContent("تم صرف المرتب");
    expect(mocks.invalidate).toHaveBeenCalled();
  });
  it("يطلب تأكيد تداخل الأسبوعي ويحفظ التعديل والملاحظة", async () => {
    mocks.preview.mockResolvedValue({ ...row, employee: { ...row.employee, payType: "WEEKLY" }, overlappingPayment: true });
    const user = userEvent.setup(); renderPage();
    await user.click(await screen.findByRole("button", { name: "صرف مرتب منى" }));
    const checkbox = await screen.findByRole("checkbox");
    await user.click(screen.getByRole("button", { name: "تأكيد الصرف النقدي" }));
    expect(mocks.pay).not.toHaveBeenCalled();
    expect(await screen.findByText("راجع الصرف السابق وأكّد المتابعة.")).toBeInTheDocument();
    await user.click(checkbox);
    await user.type(screen.getByLabelText("تعديل المبلغ النهائي (اختياري)"), "250");
    await user.type(screen.getByLabelText("سبب تعديل المبلغ"), "تسوية متفق عليها");
    await user.click(screen.getByRole("button", { name: "تأكيد الصرف النقدي" }));
    await waitFor(() => expect(mocks.pay).toHaveBeenCalledWith(expect.objectContaining({ amount: "250", note: "تسوية متفق عليها", confirmOverlap: true })));
  });
  it("يعرض تعارض استحقاق الأجر ويحافظ على المدخلات عند خطأ الخادم", async () => {
    mocks.pay.mockRejectedValue(new Error("حصلت مشكلة، جرّب تاني"));
    const user = userEvent.setup(); renderPage();
    await user.click(await screen.findByRole("button", { name: "صرف مرتب منى" }));
    await screen.findByText("المبلغ المحسوب");
    await user.type(screen.getByLabelText("ملاحظة (اختياري)"), "مراجعة");
    await user.click(screen.getByRole("button", { name: "تأكيد الصرف النقدي" }));
    await screen.findByText("حصلت مشكلة، جرّب تاني");
    expect(screen.getByLabelText("ملاحظة (اختياري)")).toHaveValue("مراجعة");
  });
  it("يمنع الصرف عندما توجد فترة تحتاج تصحيحًا ماليًا", async () => {
    mocks.preview.mockResolvedValue({ ...row, correctionRequired: "الفترة بها أجور يومية مسجلة بالفعل." });
    const user = userEvent.setup(); renderPage();
    await user.click(await screen.findByRole("button", { name: "صرف مرتب منى" }));
    await screen.findByText("الفترة بها أجور يومية مسجلة بالفعل.");
    expect(screen.getByRole("button", { name: "تأكيد الصرف النقدي" })).toBeDisabled();
  });
});
