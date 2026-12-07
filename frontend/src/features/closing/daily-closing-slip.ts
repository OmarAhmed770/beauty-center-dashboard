import { netLabel, creditLabel, type DailyClosing } from "@/features/closing/types";
import { escapePrintHtml as escapeHtml, printMoney, receiptTime, thermalHeader, thermalPrintStyles, printThermalHtml } from "@/lib/thermal-print";

// Existing seeded labels are used only for zero-activity rows absent from older snapshots.
// A saved payment-method name/amount always takes precedence, including custom methods.
const defaultMethods = [
  ["CASH", "نقدي"], ["VISA", "فيزا"], ["INSTAPAY", "إنستاباي"],
  ["FAWRY", "فوري"], ["VODAFONE_CASH", "فودافون كاش"],
] as const;

type SlipFields = Pick<DailyClosing,"businessDate"|"closedAt"|"closedBy"|"netSales"|"expenseTotal"|"salariesPaid"|"paidBonuses"|"netAfterSalaries"|"completedInvoiceCount"|"hairSoldGrams"|"paymentMethodBreakdown"|"salaryPaymentBreakdown"|"bonusBreakdown"|"debt">;
export function buildDailyClosingSlipHtml(closing: SlipFields & {status?: DailyClosing["status"]}, logoDataUrl?: string | null, month?: {label:string; end:string}): string {
  if (!closing.closedAt || closing.status === "OPEN") throw new Error("لا توجد لقطة إقفال محفوظة للطباعة.");
  const money = (value: string | number | null | undefined) => value == null
    ? "غير مسجل في اللقطة" : `<bdi>${printMoney(value)}</bdi>`;
  const row = (label: string, value: string, className = "") => `<tr class="${className}"><th scope="row">${escapeHtml(label)}</th><td>${value}</td></tr>`;
  const methods = defaultMethods.map(([code, label]) => {
    const saved = closing.paymentMethodBreakdown.find((method) => method.code === code);
    return row(saved?.displayNameArabic ?? label, money(saved?.netAmount ?? 0));
  }).join("") + closing.paymentMethodBreakdown.filter((method) => !defaultMethods.some(([code]) => code === method.code))
    .map((method) => row(method.displayNameArabic, money(method.netAmount))).join("");
  const employees = closing.salaryPaymentBreakdown == null
    ? '<tr><td colspan="2">تفصيل الموظفين غير مسجل لهذه اللقطة</td></tr>'
    : closing.salaryPaymentBreakdown.length === 0
      ? '<tr><td colspan="2">لا يوجد</td></tr>'
      : closing.salaryPaymentBreakdown.map((employee) => row(employee.employeeName, money(employee.amount))).join("");
  const date = escapeHtml(closing.businessDate.replaceAll("-", "/"));
  const closedDate = escapeHtml(closing.closedAt.split("T")[0].replaceAll("-", "/"));
  const heading = month ? "إقفال شهري" : "إقفال يومي";
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${heading} ${date}</title><style>${thermalPrintStyles}</style></head><body><section class="slip closing">${thermalHeader(logoDataUrl, heading)}
    <table class="closing-table"><tbody>
    ${month ? row("الشهر",escapeHtml(month.label)) + row("الفترة",`<bdi>${date} — ${escapeHtml(month.end)}</bdi>`) : row("تاريخ اليوم", `<bdi>${date}</bdi>`)}
    ${row(month ? "وقت إعداد التقرير" : "وقت الإقفال", `<bdi>${closedDate}</bdi><br><bdi>${escapeHtml(receiptTime(closing.closedAt))}</bdi>`)}
    ${row("بواسطة", `<span class="actor">${escapeHtml(closing.closedBy)}</span>`)}
    ${row("المبيعات", money(closing.netSales))}
    ${row("المصروفات", money(closing.expenseTotal))}
    ${row("المرتبات المصروفة", money(closing.salariesPaid))}${Number(closing.paidBonuses) > 0 ? row("البونص المصروف",money(closing.paidBonuses)) : ""}
    ${row(netLabel(closing.paidBonuses), money(closing.netAfterSalaries), "total")}
    ${row("عدد الفواتير", `<bdi>${escapeHtml(closing.completedInvoiceCount)}</bdi>`)}
    ${row("الشعر المباع (جرام)", closing.hairSoldGrams == null ? "—" : `<bdi>${escapeHtml(closing.hairSoldGrams)}</bdi>`)}
    <tr class="section"><th colspan="2">المبيعات حسب طريقة الدفع</th></tr>${methods}${month && closing.debt ? row("مديونية الشهر",money(closing.debt.deferredSales)) + row("تحصيلات مديونيات الشهر",money(closing.debt.collections)) + row("إجمالي الديون المفتوحة",money(closing.debt.outstanding)) + row("إجمالي المحصّل فعلياً",money(closing.debt.actualCollected)) : closing.debt ? (closing.debt.creditMethodTotal > 0 ? row(creditLabel,money(closing.debt.creditMethodTotal)) : "") + (closing.debt.outstanding == null ? row("مبيعات آجلة اليوم (غير محصّلة)",money(closing.debt.deferredSales)) : row("إجمالي الديون المفتوحة",money(closing.debt.outstanding))) + row("تحصيلات مديونيات اليوم",money(closing.debt.collections)) + row("إجمالي المحصّل فعلياً اليوم",money(closing.debt.actualCollected)) : ""}
    <tr class="section"><th colspan="2">الموظفون</th></tr>${employees}
    ${row("إجمالي المرتبات", money(closing.salariesPaid), "total")}${Number(closing.paidBonuses)>0 ? '<tr class="section"><th colspan="2">البونص</th></tr>' + (closing.bonusBreakdown ?? []).map(e => row(e.employeeName,money(e.amount))).join("") + row("إجمالي البونص",money(closing.paidBonuses),"total") : ""}
    </tbody></table></section></body></html>`;
}

export async function printDailyClosingSlip(closing: DailyClosing, logoDataUrl?: string | null): Promise<void> {
  await printThermalHtml(buildDailyClosingSlipHtml(closing, logoDataUrl), "طباعة الإقفال اليومي");
}
