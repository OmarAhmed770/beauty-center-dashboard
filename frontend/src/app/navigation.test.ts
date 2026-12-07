import { describe, expect, it } from "vitest";
import { visibleAdvancedNavigation, visiblePrimaryNavigation } from "@/app/navigation";

describe("التنقل المبسط", () => {
  it("يعرض للموظف شاشة الأوردر وأوردرات النهارده فقط", () => {
    expect(visiblePrimaryNavigation(["ADD_ORDERS"]).map((item) => item.path)).toEqual(["/orders/new", "/orders/today"]);
    expect(visibleAdvancedNavigation(["ADD_ORDERS"])).toEqual([]);
  });

  it("يعرض الأوردرات والمرتبات للمالك مع الحفاظ على المداخل المتقدمة", () => {
    expect(visiblePrimaryNavigation(undefined, true).map((item) => item.path)).toEqual([
      "/dashboard",
      "/orders/new",
      "/sales",
      "/debts",
      "/expenses",
      "/catalog",
      "/hair",
      "/employees",
      "/payroll",
      "/daily-closing",
      "/monthly-closing",
    ]);
    expect(visibleAdvancedNavigation(undefined, true).map((item) => item.path)).toEqual([
      "/reports",
      "/sales",
      "/settings",
    ]);
  });

  it("لا يمنح صلاحية المرتبات حتى للموظف الذي يدير الموظفين والفواتير", () => {
    const paths = visiblePrimaryNavigation(["EMPLOYEES", "INVOICES_AND_RETURNS"]).map((item) => item.path);
    expect(paths).toContain("/sales");
    expect(paths).not.toContain("/payroll");
  });

  it("يعرض الإعدادات لموظف النسخ الاحتياطي فقط دون فتح باقي الإدارات", () => {
    expect(visiblePrimaryNavigation(["BACKUP_MANAGEMENT"])).toEqual([]);
    expect(visibleAdvancedNavigation(["BACKUP_MANAGEMENT"]).map((item) => item.path)).toEqual(["/settings"]);
  });
});
