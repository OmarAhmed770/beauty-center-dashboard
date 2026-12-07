import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DailyClosingReportView } from "@/features/closing/daily-closing-report-view";
import type { DailyClosing } from "@/features/closing/types";

const saved = { businessDate: "2026-11-01", status: "CLOSED", closingVersion: 1, grossSales: 1000, discounts: 100,
  refunds: 50, netSales: 850, expenseTotal: 120, employeeCost: 350, costOfSoldItemsAndHair: 80, netProfit: 300,
  expectedCash: 380, actualCash: 380, cashDifference: 0, paymentMethodBreakdown: [], expenseCategoryBreakdown: [],
  closedBy: "owner", closedAt: "2026-11-01T20:00:00", notes: null, reopeningReason: null, reopenCount: 0,
} as unknown as DailyClosing;
describe("الإقفال والطباعة", () => {
  it("يعرض قيم النسخة المحفوظة للصافي النقدي والربح دون إعادة حسابها", () => {
    render(<DailyClosingReportView closing={{ ...saved, salariesPaid: 350, netAfterSalaries: 380 }} />);
    expect(screen.getByText("مرتبات").parentElement).toHaveTextContent("350 ج.م");
    expect(screen.getByText("صافي بعد المرتبات").parentElement).toHaveTextContent("380 ج.م");
    expect(screen.getByText("صافي الربح").parentElement).toHaveTextContent("300 ج.م");
  });
  it("لا يخترع أرقام مرتبات أو يغيّر عرض اللقطات القديمة", () => {
    render(<DailyClosingReportView closing={{ ...saved, salariesPaid: null, netAfterSalaries: null }} />);
    expect(screen.queryByText("مرتبات")).not.toBeInTheDocument();
    expect(screen.queryByText("صافي بعد المرتبات")).not.toBeInTheDocument();
    expect(screen.getByText("صافي الربح").parentElement).toHaveTextContent("300 ج.م");
  });
});
