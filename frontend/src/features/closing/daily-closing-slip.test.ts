import { describe, expect, it } from "vitest";
import { buildDailyClosingSlipHtml } from "@/features/closing/daily-closing-slip";
import type { DailyClosing } from "@/features/closing/types";

export const savedClosing = {
  id: 1, closingVersion: 1, businessDate: "2026-11-28", status: "CLOSED", closedAt: "2026-11-28T20:11:07",
  closedBy: "owner", netSales: 600, expenseTotal: 50, salariesPaid: 100, netAfterSalaries: 450,
  grossSales: 650, discounts: 20, refunds: 30, netProfit: 399, completedInvoiceCount: 3,
  paymentMethodBreakdown: [
    { code: "CASH", displayNameArabic: "كاش المركز", netAmount: 100 },
    { code: "VISA", displayNameArabic: "فيزا", netAmount: 200 },
    { code: "INSTAPAY", displayNameArabic: "إنستاباي", netAmount: 300 },
  ],
  salaryPaymentBreakdown: [{ employeeId: 1, employeeName: "موظفة تجريبية", amount: 100 }],
} as DailyClosing;

describe("إيصال الإقفال المختصر", () => {
  it("يطبع صفحة واحدة من اللقطة وثلاث طرق دفع ومرتبًا ومصروفًا دون إعادة الحساب", () => {
    const before = JSON.stringify(savedClosing);
    const html = buildDailyClosingSlipHtml(savedClosing);
    const document = new DOMParser().parseFromString(html, "text/html");
    const rows = Array.from(document.querySelectorAll("tr"));
    const value = (label: string) => rows.find((row) => row.querySelector("th")?.textContent === label)?.querySelector("td")?.textContent;
    expect(document.querySelectorAll(".slip")).toHaveLength(1);
    expect(document.querySelector(".customer")).toBeNull();
    expect(value("المبيعات")).toBe("600.00");
    expect(value("المصروفات")).toBe("50.00");
    expect(value("المرتبات المصروفة")).toBe("100.00");
    expect(value("صافي بعد المرتبات")).toBe("450.00");
    expect(value("عدد الفواتير")).toBe("3");
    expect(value("الشعر المباع (جرام)")).toBe("—");
    const snapshot = { ...savedClosing, hairSoldGrams: 125.5 };
    expect(buildDailyClosingSlipHtml(snapshot)).toContain("<bdi>125.5</bdi>");
    expect(buildDailyClosingSlipHtml({ ...snapshot, status: "REOPENED" })).toBe(buildDailyClosingSlipHtml(snapshot));
    expect(value("كاش المركز")).toBe("100.00");
    expect(value("فيزا")).toBe("200.00");
    expect(value("إنستاباي")).toBe("300.00");
    expect(value("فوري")).toBe("0.00");
    expect(value("فودافون كاش")).toBe("0.00");
    expect(["كاش المركز", "فيزا", "إنستاباي", "فوري", "فودافون كاش"].reduce((sum, label) => sum + Number(value(label)), 0)).toBe(600);
    expect(value("موظفة تجريبية")).toBe("100.00");
    expect(value("إجمالي المرتبات")).toBe("100.00");
    expect(value("وقت الإقفال")).toBe("2026/11/2808:11:07 م");
    expect(document.body.textContent).not.toMatch(/صافي الربح|أصناف|نقدية|تكلفة|399/);
    expect(buildDailyClosingSlipHtml(savedClosing)).toBe(html);
    expect(JSON.stringify(savedClosing)).toBe(before);
  });

  it("يحفظ المرتبات اليومية والأسبوعية والشهرية ولا يخترع المرتبات للقطات القديمة", () => {
    const employees = ["اليومي", "الأسبوعي", "الشهري"].map((name, index) => ({ employeeId: index + 1, employeeName: name, amount: (index + 1) * 100 }));
    const html = buildDailyClosingSlipHtml({ ...savedClosing, salariesPaid: 600, netAfterSalaries: -50, salaryPaymentBreakdown: employees });
    for (const employee of employees) expect(html).toContain(employee.employeeName);
    expect(html).toContain("-50.00");
    expect(buildDailyClosingSlipHtml({ ...savedClosing, salariesPaid: 0, salaryPaymentBreakdown: [] })).toContain("لا يوجد");
    const old = buildDailyClosingSlipHtml({ ...savedClosing, salariesPaid: null, netAfterSalaries: null, salaryPaymentBreakdown: null });
    expect(old).toContain("غير مسجل في اللقطة");
    expect(old).toContain("تفصيل الموظفين غير مسجل لهذه اللقطة");
  });

  it("لا يطبع المعاينة الحية أو يسرب HTML من أسماء الموظفين", () => {
    expect(() => buildDailyClosingSlipHtml({ ...savedClosing, status: "OPEN" })).toThrow("لا توجد لقطة");
    const html = buildDailyClosingSlipHtml({ ...savedClosing, salaryPaymentBreakdown: [{ employeeId: 1, employeeName: "<script>bad</script>", amount: 100 }] });
    expect(new DOMParser().parseFromString(html, "text/html").querySelector("script")).toBeNull();
  });
  it("يفصل البيع الآجل عن الرصيد ويحفظ عرض اللقطات القديمة", () => {
    const debt = { creditMethodTotal:4500, deferredSales:4500, collections:3000, actualCollected:52670, customers:[] };
    const old = buildDailyClosingSlipHtml({ ...savedClosing, debt });
    expect(old).toContain("مبيعات آجلة اليوم (غير محصّلة)");
    const html = buildDailyClosingSlipHtml({ ...savedClosing, debt:{...debt,outstanding:1500}, paidBonuses:5000,
      netAfterSalaries:47520, bonusBreakdown:[{ employeeId:1, employeeName:"موظفة البونص", amount:5000 }] });
    for (const text of ["مديونية اليوم", "إجمالي الديون المفتوحة", "1500.00", "47520.00", "إجمالي البونص", "موظفة البونص"]) expect(html).toContain(text);
    expect(html).not.toContain("غير محصّلة");
    expect(old).not.toContain("البونص المصروف");
  });
});
