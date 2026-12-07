import { validMobile, mobileMessage } from "@/lib/egyptian-mobile";
import { z } from "zod";
import type { EmployeeTotals, EmployeeTransactionType } from "@/features/employees/types";
import type { UserRole } from "@/types/auth";

const moneyPattern = /^\d{1,17}(\.\d{1,2})?$/;

export const employeeSchema = z.object({
  name: z.string().trim().min(1, "اسم الموظف مطلوب").max(150, "يجب ألا يتجاوز الاسم 150 حرفًا"),
  phone: z.string().refine(v => validMobile(v), mobileMessage),
  defaultDailyWage: z.string().trim().min(1, "الأجر اليومي مطلوب").regex(moneyPattern, "أدخل مبلغًا صحيحًا بمنزلتين عشريتين كحد أقصى"),
  notes: z.string().trim().max(2000, "يجب ألا تتجاوز الملاحظات 2000 حرف"),
  payType: z.enum(["DAILY", "WEEKLY", "MONTHLY"]).optional(),
  payRate: z.string().trim().regex(moneyPattern, "أدخل قيمة أجر صحيحة").optional(),
});

export type EmployeeFormValues = z.infer<typeof employeeSchema>;

export const employeeTransactionSchema = z.object({
  type: z.enum(["DAILY_WAGE", "ADVANCE", "BONUS", "DEDUCTION", "COMMISSION", "PAYMENT"]),
  amount: z.string().trim().regex(moneyPattern, "أدخل مبلغًا صحيحًا بمنزلتين عشريتين كحد أقصى").refine((value) => Number(value) > 0, "يجب أن يكون المبلغ أكبر من صفر"),
  businessDate: z.string().min(1, "تاريخ العمل مطلوب"),
  paymentMethod: z.string(),
  notes: z.string().trim().max(2000, "يجب ألا تتجاوز الملاحظات 2000 حرف"),
}).refine(v => v.type !== "DEDUCTION" || !!v.notes, { path: ["notes"], message: "اكتب سبب الخصم" });

export type EmployeeTransactionFormValues = z.infer<typeof employeeTransactionSchema>;

export const employeeTransactionTypeLabels: Record<EmployeeTransactionType, string> = {
  DAILY_WAGE: "أجر يومي",
  ADVANCE: "سلفة",
  BONUS: "بونص",
  DEDUCTION: "خصم",
  COMMISSION: "بونص",
  PAYMENT: "دفعة للموظف",
  SALARY: "استحقاق مرتب",
};

export const payTypeLabels = { DAILY: "يومي", WEEKLY: "أسبوعي", MONTHLY: "شهري" } as const;
export const employeeTransactionTypes = Object.keys(employeeTransactionTypeLabels).filter((type) => type !== "SALARY") as EmployeeTransactionFormValues["type"][];
const receptionistTransactionTypes: EmployeeTransactionFormValues["type"][] = ["DAILY_WAGE"];

export function availableEmployeeTransactionTypes(roles: readonly UserRole[], canManageEmployees = false): EmployeeTransactionFormValues["type"][] {
  return roles.includes("OWNER") || canManageEmployees ? employeeTransactionTypes : receptionistTransactionTypes;
}

export function employeeTotalCards(t: EmployeeTotals): [string, number | string][] {
  const legacyPayments = Math.round((Number(t.payments) - Number(t.salaryPaid ?? 0)) * 100) / 100;
  const cards: [string, number | string][] = [
    ["السلف", t.advances], ["البونص", (Number(t.bonuses) + Number(t.commissions)).toFixed(2)],
    ["الخصومات", t.deductions], ["المرتب المدفوع", t.salaryPaid ?? 0], ["صافي الاستحقاق", t.netEntitlement],
  ];
  if (Number(t.dailyWages)) cards.push(["الأجور اليومية", t.dailyWages]);
  if (Number(t.salaryAccruals)) cards.push(["استحقاق مرتب أسبوعي / شهري", t.salaryAccruals!]);
  if (legacyPayments) cards.push(["دفعات أخرى", legacyPayments]);
  return cards;
}
