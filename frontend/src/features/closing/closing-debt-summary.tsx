import { formatEgp } from "@/lib/format";
import type { DebtClosing } from "./types";

export function ClosingDebtSummary({debt}:{debt?:DebtClosing}) {
  if (!debt) return null;
  return <section className="space-y-1">
    {debt.outstanding == null ? <p>مبيعات آجلة اليوم (غير محصّلة): {formatEgp(debt.deferredSales)}</p> : <p>إجمالي الديون المفتوحة: {formatEgp(debt.outstanding)}</p>}
    <p>تحصيلات مديونيات اليوم: {formatEgp(debt.collections)}</p>
    <strong>إجمالي المحصّل فعلياً اليوم: {formatEgp(debt.actualCollected)}</strong>
    {!!debt.customers.length && <div className="print:hidden"><h3>عملاء الآجل اليوم</h3>{debt.customers.map(c=><p key={c.invoiceId}>{c.name} · فاتورة {c.code} · المتبقي {formatEgp(c.remaining)}</p>)}{debt.outstanding != null && <strong>إجمالي المتبقي على عملاء اليوم: {formatEgp(debt.customers.reduce((sum,c)=>sum+Math.round(c.remaining*100),0)/100)}</strong>}</div>}
  </section>;
}
