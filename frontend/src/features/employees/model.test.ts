import { describe, expect, it } from "vitest";
import { availableEmployeeTransactionTypes, employeeSchema, employeeTotalCards, employeeTransactionTypeLabels, employeeTransactionSchema } from "@/features/employees/model";

describe("نماذج الموظفين", () => {
  it("يتحقق من الحقول الأساسية للموظف", () => {
    expect(employeeSchema.safeParse({ name: "", phone: "", defaultDailyWage: "100", notes: "" }).success).toBe(false);
    expect(employeeSchema.safeParse({ name: "مريم", phone: "", defaultDailyWage: "350.50", notes: "" }).success).toBe(true);
  });

  it("يجمع البونص القديم والجديد ويفصل المرتب عن الدفعات الأخرى", () => {
    expect(employeeTransactionTypeLabels.COMMISSION).toBe("بونص");
    expect(employeeTransactionTypeLabels.BONUS).toBe("بونص");
    const totals = { employeeId: 1, employeeName: "test", fromDate: "", toDate: "", dailyWages: 0, bonuses: 10, commissions: 90, deductions: 50, advances: 200, payments: 120, salaryPaid: 100, netEntitlement: -270 };
    expect(Object.fromEntries(employeeTotalCards(totals))).toMatchObject({ "البونص": "100.00", "المرتب المدفوع": 100, "دفعات أخرى": 20 });
  });

  it("يرفض مبلغ الحركة غير الموجب", () => {
    const result = employeeTransactionSchema.safeParse({ type: "DAILY_WAGE", amount: "0", businessDate: "2026-07-26", paymentMethod: "", notes: "" });
    expect(result.success).toBe(false);
  });

  it("يقصر موظف الاستقبال على الأجر اليومي", () => {
    expect(availableEmployeeTransactionTypes(["RECEPTIONIST"])).toEqual(["DAILY_WAGE"]);
    expect(availableEmployeeTransactionTypes(["RECEPTIONIST"], true)).toContain("PAYMENT");
  });
});
