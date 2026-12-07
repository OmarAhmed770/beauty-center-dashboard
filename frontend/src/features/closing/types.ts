import type { ExpenseCategoryFinancialTotal, FinancialSummary, PaymentFinancialTotal } from "@/features/reports/types";
import type { MoneyValue } from "@/lib/format";

export type DailyClosingStatus = "OPEN" | "CLOSED" | "REOPENED";

export interface DebtClosing {outstanding?:number|null; creditMethodTotal:number; deferredSales:number; collections:number; actualCollected:number; customers:{invoiceId:number;name:string;code:string;remaining:number}[]}

export type BonusRows = {employeeId:number; employeeName:string; amount:MoneyValue}[];
export const netLabel = (bonus?: MoneyValue | null) => Number(bonus) > 0 ? "صافي بعد المرتبات والبونص" : "صافي بعد المرتبات";
export const creditLabel = "مديونية اليوم";

export interface DailyClosingPreview {
  bonusBreakdown?: BonusRows;
  debt?: DebtClosing;
  businessDate: string;
  status: DailyClosingStatus;
  liveFinancials: FinancialSummary;
}

export interface DailyClosing {
  paidBonuses?: MoneyValue | null;
  bonusBreakdown?: BonusRows;
  debt?: DebtClosing;
  id: number;
  businessDate: string;
  closingVersion: number;
  status: DailyClosingStatus;
  grossSales: MoneyValue;
  discounts: MoneyValue;
  refunds: MoneyValue;
  netSales: MoneyValue;
  completedInvoiceCount: number;
  expenseTotal: MoneyValue;
  dailyWages: MoneyValue;
  bonuses: MoneyValue;
  commissions: MoneyValue;
  employeeCost: MoneyValue;
  advances: MoneyValue;
  employeePayments: MoneyValue;
  costOfSoldItemsAndHair: MoneyValue;
  netProfit: MoneyValue;
  salariesPaid?: MoneyValue | null;
  netAfterSalaries?: MoneyValue | null;
  salaryAccruals?: MoneyValue | null;
  hairSoldGrams?: MoneyValue | null;
  salaryPaymentBreakdown?: { employeeId: number; employeeName: string; amount: MoneyValue }[] | null;
  cashPaymentsReceived: MoneyValue;
  cashExpenses: MoneyValue;
  cashEmployeePayments: MoneyValue;
  cashRefunds: MoneyValue;
  cashAdjustments: MoneyValue;
  expectedCash: MoneyValue;
  actualCash: MoneyValue;
  cashDifference: MoneyValue;
  paymentMethodBreakdown: PaymentFinancialTotal[];
  expenseCategoryBreakdown: ExpenseCategoryFinancialTotal[];
  closedBy: string;
  closedAt: string;
  notes: string | null;
  reopenedBy: string | null;
  reopenedAt: string | null;
  reopeningReason: string | null;
  reopenCount: number;
  createdAt: string;
  updatedAt: string;
}
