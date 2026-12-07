import { useState } from "react";
import { MonthlyRecord,useMonthRecord } from "./monthly-record";
import { ChevronLeft, ChevronRight, CalendarDays, Printer } from "lucide-react";
import { DialogShell } from "@/components/shared/dialog-shell";
import { useAuth } from "@/features/auth/auth-context";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { useBusinessDate } from "@/lib/business-day";
import { formatArabicDateTime, formatMoney } from "@/lib/format";
import { useBusinessProfile } from "@/features/business/currency-context";
import { PrintableViewWrapper } from "@/components/shared/printable-view-wrapper";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { printThermalHtml } from "@/lib/thermal-print";
import type { FinancialSummary } from "@/features/reports/types";
import { buildDailyClosingSlipHtml } from "./daily-closing-slip";
import { Totals } from "./closing-totals-table";
import { ClosingBonusSummary } from "./closing-bonus-summary";
import { netLabel, type BonusRows, type DebtClosing } from "./types";

interface Monthly {
  month:string; generatedAt:string; generatedBy:string; summary:FinancialSummary; hairSoldGrams:number;
  salaryPaymentBreakdown:BonusRows; bonusBreakdown:BonusRows; debt:DebtClosing;
}
function shift(month:string, offset:number) {
  const [year,m]=month.split("-").map(Number);
  return new Date(Date.UTC(year,m-1+offset,1)).toISOString().slice(0,7);
}
export default function MonthlyClosingPage() {
  const today=useBusinessDate(), [picked,setPicked]=useState(""), month=picked || today.slice(0,7);
  const {profile}=useBusinessProfile(), [printError,setPrintError]=useState(false);
  const past=month<today.slice(0,7), record=useMonthRecord(month,past),hidden=past && (!record.isSuccess || record.data.purged), owner=useAuth().hasAnyRole(["OWNER"]), client=useQueryClient();
  const [ticket,setTicket]=useState<{month:string;generatedAt:string}|null>(null);
  const query=useQuery({enabled:!hidden,queryKey:["monthly-closing",month],queryFn:async()=>(await apiClient.get<Monthly>("/api/v1/closings/monthly",{params:{month}})).data});
  const data=hidden?undefined:query.data,s=data?.summary;
  function print() {
    if(!data || !s) return;
    setPrintError(false);
    const html=buildDailyClosingSlipHtml({...data,...s,businessDate:s.fromDate,closedAt:data.generatedAt,closedBy:data.generatedBy,
      expenseTotal:s.expenses,paymentMethodBreakdown:s.paymentTotalsByMethod},profile?.logoDataUrl,{label:month,end:s.toDate});
    void printThermalHtml(html,"طباعة الإقفال الشهري").then(()=>{if(owner&&record.data?.createdAt)setTicket({month,generatedAt:data.generatedAt})}).catch(()=>setPrintError(true));
  }
  const label=new Intl.DateTimeFormat("ar-EG-u-nu-latn",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(month+"-01T12:00:00Z"));
  return <main dir="rtl" className="space-y-4">
    {ticket && <DialogShell open onOpenChange={()=>setTicket(null)} title="هل خرجت ورقة الإقفال الشهري سليمة؟"><Button onClick={async()=>{const params=ticket;setTicket(null);try{await apiClient.post("/api/v1/closings/monthly/record/printed",null,{params});await client.invalidateQueries({queryKey:["monthly-record",params.month]})}catch{setPrintError(true)}}}>نعم، طُبعت</Button><Button onClick={()=>setTicket(null)}>لا</Button></DialogShell>}
    {month<today.slice(0,7) && <MonthlyRecord key={month} month={month}/>}
    <div className="mx-auto max-w-[1200px] space-y-4 print:hidden">
      <div className="flex items-center gap-2">
        <Button variant="outline" aria-label="الشهر السابق" onClick={()=>setPicked(shift(month,-1))}><ChevronRight/></Button>
        <label className="relative flex min-h-11 items-center gap-2 rounded-full bg-surface-soft px-5 font-bold text-primary focus-within:ring-2"><CalendarDays size={17}/>{label}
          <input className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="الشهر" type="month" value={month} onClick={e=>e.currentTarget.showPicker?.()} onChange={e=>setPicked(e.target.value)}/></label>
        <Button variant="outline" aria-label="الشهر التالي" onClick={()=>setPicked(shift(month,1))}><ChevronLeft/></Button>
      </div>
      {record.data?.purged && <><h2 className="text-2xl font-black">إقفال شهر {label}</h2><p className="text-sm text-muted">إعداد: {record.data.createdBy} · {formatArabicDateTime(record.data.createdAt!)}</p><EmptyMonth/></>}
      {!hidden && <><header className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-2xl font-black">إقفال شهر {label}</h2>
          {s && data && <p className="mt-2 text-sm text-muted"><bdi>{s.fromDate} — {s.toDate}</bdi> · إعداد: {data.generatedBy} · {formatArabicDateTime(data.generatedAt)}</p>}</div>
        {s && <div className="grid grid-cols-2 gap-2"><Button className="h-10 border border-primary" onClick={print}><Printer size={16}/>إيصال حراري</Button><Button className="h-10" variant="outline" onClick={()=>window.print()}><Printer size={16}/>طباعة A4</Button></div>}
      </header>
      {query.isError ? <ErrorState error={query.error} onRetry={()=>void query.refetch()}/> : !s || !data ?
        <div role="status" aria-label="جارٍ تحميل الإقفال الشهري" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({length:6},(_,i)=><div key={i} className="h-24 rounded-xl bg-surface-soft motion-safe:animate-pulse"/>)}</div> :
        <MonthFigures data={data}/>}</>}
      {printError && <p role="alert">تعذرت الطباعة، حاول مرة أخرى.</p>}
    </div>
    {s && data && <PrintableViewWrapper className="hidden print:block" title="الإقفال الشهري" allowReceipt onReceiptPrint={print}>
      <h2 className="text-xl font-black">إقفال شهري · <bdi>{month}</bdi></h2>
      <p>غير مثبّت (أرقام حيّة) · <bdi>{s.fromDate} — {s.toDate}</bdi></p><p>إعداد: {data.generatedBy} · {formatArabicDateTime(data.generatedAt)}</p>
      {printError && <p role="alert">تعذرت الطباعة، حاول مرة أخرى.</p>}
      <section className="my-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{Object.entries({
        المبيعات:formatMoney(s.netSales),المصروفات:formatMoney(s.expenses),"المرتبات المصروفة":formatMoney(s.salariesPaid ?? 0),
        "البونص المصروف":formatMoney(s.paidBonuses ?? 0),[netLabel(s.paidBonuses)]:formatMoney(s.netAfterSalaries ?? 0),
        "عدد الفواتير":s.completedInvoiceCount,"الشعر المباع (جرام)":data.hairSoldGrams
      }).map(([label,value])=><Card className="p-3" key={label}>{label}<strong className="block">{value}</strong></Card>)}</section>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4"><h3>المبيعات حسب طريقة الدفع</h3>{s.paymentTotalsByMethod.map(p=><p key={p.code}>{p.displayNameArabic}: {formatMoney(p.netAmount)}</p>)}
        <p>مديونية الشهر: {formatMoney(data.debt.deferredSales)}</p><p>تحصيلات مديونيات الشهر: {formatMoney(data.debt.collections)}</p>
        <p>إجمالي الديون المفتوحة: {formatMoney(data.debt.outstanding ?? 0)}</p><strong>إجمالي المحصّل فعلياً: {formatMoney(data.debt.actualCollected)}</strong></Card>
        <Card className="p-4"><h3>المصروفات حسب التصنيف</h3>{s.expenseTotalsByCategory.map(e=><p key={e.categoryId}>{e.nameArabic}: {formatMoney(e.amount)}</p>)}{!s.expenseTotalsByCategory.length && "لا يوجد"}</Card>
        <Card className="p-4"><h3>الموظفون</h3>{data.salaryPaymentBreakdown.map(e=><p key={e.employeeId}>{e.employeeName}: {formatMoney(e.amount)}</p>)}{!data.salaryPaymentBreakdown.length && "لا يوجد"}<p>إجمالي المرتبات: {formatMoney(s.salariesPaid ?? 0)}</p></Card>
        <ClosingBonusSummary total={s.paidBonuses} rows={data.bonusBreakdown}/></div>
    </PrintableViewWrapper>}
  </main>;
}

function EmptyMonth(){return <Card className="p-10 text-center font-bold">لا توجد بيانات لهذا الشهر</Card>}

function MonthFigures({data}:{data:Monthly}) {
  const s=data.summary,d=data.debt;
  const metrics=[
    ["المبيعات",formatMoney(s.netSales),"text-emerald-700"],["المصروفات",formatMoney(s.expenses),"text-red-700"],
    ["المرتبات المصروفة",formatMoney(s.salariesPaid??0),"text-orange-800"],["البونص المصروف",formatMoney(s.paidBonuses??0),"text-orange-800"],
    ["عدد الفواتير",s.completedInvoiceCount,""],["الشعر المباع (جرام)",data.hairSoldGrams,""],
  ] as const;
  if (![s.completedInvoiceCount,s.netSales,s.refunds,s.expenses,s.salariesPaid,s.paidBonuses,d.deferredSales,d.outstanding,d.collections,data.hairSoldGrams].some(Number))
    return <EmptyMonth/>;
  return <div className="space-y-4"><Card className="border-soft-border bg-surface-soft p-5"><p className="font-bold">صافي بعد المرتبات والبونص</p>
    <strong className={"block text-3xl tabular-nums "+(Number(s.netAfterSalaries)<0?"text-red-700":"text-emerald-700")}>{formatMoney(s.netAfterSalaries??0)}</strong></Card>
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{metrics.map(([name,value,tone])=><Card key={name} className="p-4"><small className="text-muted">{name}</small><strong className={"block text-xl tabular-nums "+tone}>{value}</strong></Card>)}</section>
    <section className="grid gap-4 lg:grid-cols-2">
      <Card className="min-w-0 p-4"><Totals title="المبيعات حسب طريقة الدفع" column="الطريقة" percent="النسبة من المبيعات" rows={[...s.paymentTotalsByMethod.map(p=>[p.displayNameArabic,Number(p.netAmount)] as const),["مديونية الشهر",d.deferredSales]]} total={Number(s.netSales)} footer="إجمالي المبيعات"/>
        <div className="mt-3 space-y-1 rounded-xl bg-surface-soft p-3 text-sm">تحصيلات مديونيات الشهر: {formatMoney(d.collections)}<p>إجمالي الديون المفتوحة: {formatMoney(d.outstanding??0)}</p><strong>إجمالي المحصّل فعلياً: {formatMoney(d.actualCollected)}</strong></div></Card>
      <Card className="min-w-0 p-4"><Totals title="المصروفات حسب التصنيف" column="التصنيف" percent="النسبة" rows={s.expenseTotalsByCategory.map(e=>[e.nameArabic,Number(e.amount)])} total={Number(s.expenses)} footer="إجمالي المصروفات"/></Card>
      {([[data.salaryPaymentBreakdown,"الموظفون (المرتبات المصروفة)","إجمالي المرتبات",s.salariesPaid],[data.bonusBreakdown,"البونص","إجمالي البونص",s.paidBonuses]] as const).map(([items,title,footer,total])=><Card className="min-w-0 p-4" key={title}><Totals title={title} column="الاسم" footer={footer} total={Number(total??0)} rows={items.map(e=>[e.employeeName,Number(e.amount)])}/></Card>)}
    </section></div>;
}
