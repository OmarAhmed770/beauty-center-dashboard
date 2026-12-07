import { apiClient } from "@/lib/api/client";
import type { Employee, PayType } from "@/features/employees/types";
import type { MoneyValue } from "@/lib/format";
import type { PageResponse } from "@/types/api";

export const payrollKeys = { all: ["payroll"] as const };
export interface PayrollPreview {
  employee: Employee; periodFrom: string; periodTo: string; presentDays: number; absentDays: number;
  manualDeductions?: MoneyValue; advances?: MoneyValue; commissions?: MoneyValue; dayValue?: MoneyValue;
  unmarkedDays: number; alreadyPaidDays: number; gross: MoneyValue; absenceDeduction: MoneyValue;
  finalAmount: MoneyValue; overlappingPayment: boolean; legacyPaymentsPresent: boolean; lastPaymentAt: string | null;
  correctionRequired: string | null;
}
export interface SalaryPayment {
  id: number; employeeId: number; employeeName: string; payType: PayType; payRate: MoneyValue;
  periodFrom: string; periodTo: string; presentDays: number; absentDays: number; unmarkedDays: number;
  gross: MoneyValue; absenceDeduction: MoneyValue; calculatedAmount: MoneyValue; amount: MoneyValue;
  note: string | null; overlapConfirmed: boolean; paidDate: string; paidAt: string; paidBy: string;
}
export async function getPayrollEmployees(): Promise<PayrollPreview[]> {
  return (await apiClient.get<PayrollPreview[]>("/api/v1/payroll/employees")).data;
}
export async function previewSalary(id: number, fromDate: string, toDate: string): Promise<PayrollPreview> {
  return (await apiClient.get<PayrollPreview>(`/api/v1/payroll/employees/${id}/preview`, { params: { fromDate, toDate } })).data;
}
export async function paySalary(input: { employeeId: number; periodFrom: string; periodTo: string; amount?: string; note?: string; confirmOverlap: boolean; clientRequestId: string }): Promise<SalaryPayment> {
  return (await apiClient.post<SalaryPayment>("/api/v1/payroll/payments", input)).data;
}
export async function getSalaryHistory(params: { employeeId?: number; fromDate?: string; toDate?: string; page: number; size: number }): Promise<PageResponse<SalaryPayment>> {
  return (await apiClient.get<PageResponse<SalaryPayment>>("/api/v1/payroll/payments", { params })).data;
}
