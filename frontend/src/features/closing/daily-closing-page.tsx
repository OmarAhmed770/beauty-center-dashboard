import { useBusinessDate } from "@/lib/business-day";
import { CalendarDays, ChevronLeft, ChevronRight, CalendarCheck, LockKeyhole, RotateCcw } from "lucide-react";
import { Totals } from "./closing-totals-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { MoneyInput } from "@/components/shared/money-input";
import { PrintableViewWrapper } from "@/components/shared/printable-view-wrapper";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {usePurgedMonths} from "./use-purged-months";
import { useAuth } from "@/features/auth/auth-context";
import { useBusinessProfile } from "@/features/business/currency-context";
import { closeDaily, closingKeys, getDailyClosingPreview, getStoredDailyClosing, reopenDaily } from "@/features/closing/api";
import { ClosingDebtSummary } from "./closing-debt-summary";
import { DailyClosingReportView } from "@/features/closing/daily-closing-report-view";
import { printDailyClosingSlip } from "@/features/closing/daily-closing-slip";
import type { DailyClosing } from "@/features/closing/types";
import { calculateCashDifference, closingStatusLabels, validateActualCash } from "@/features/closing/model";
import { FinancialSummaryView } from "@/features/reports/financial-summary-view";
import { getArabicApiErrorMessage } from "@/lib/api/errors";
import { formatEgp } from "@/lib/format";

const statusTone = { OPEN: "warning", CLOSED: "success", REOPENED: "info" } as const;

export function DailyClosingPage() {
  const { hasAnyRole } = useAuth();
  const { profile } = useBusinessProfile();
  const owner = hasAnyRole(["OWNER"]);
  const queryClient = useQueryClient();
  const today = useBusinessDate();
  const [pickedDate, setBusinessDate] = useState<string>();
  const businessDate = pickedDate ?? today;
  const [actualCash, setActualCash] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [printError, setPrintError] = useState(false);
  const printSavedClosing = (closing: DailyClosing) => {
    setPrintError(false);
    void printDailyClosingSlip(closing, profile?.logoDataUrl).catch(() => setPrintError(true));
  };
  const purged=usePurgedMonths().data?.includes(businessDate.slice(0,7));
  const previewQuery = useQuery({ queryKey: closingKeys.preview(businessDate), queryFn: () => getDailyClosingPreview(businessDate), enabled: Boolean(businessDate) });
  const storedQuery = useQuery({ queryKey: closingKeys.stored(businessDate), queryFn: () => getStoredDailyClosing(businessDate), enabled: previewQuery.data?.status !== "OPEN" });
  const refresh = async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: closingKeys.preview(businessDate) }), queryClient.invalidateQueries({ queryKey: closingKeys.stored(businessDate) }), queryClient.invalidateQueries({ queryKey: ["reports"] })]); };
  const closeMutation = useMutation({ mutationFn: () => closeDaily(businessDate, { actualCash, notes: notes.trim() || undefined }), onSuccess: async (saved) => { setConfirmClose(false); setActionError(null); printSavedClosing(saved); await refresh(); }, onError: (error) => { setConfirmClose(false); setActionError(getArabicApiErrorMessage(error)); } });
  const reopenMutation = useMutation({ mutationFn: (reason: string) => reopenDaily(businessDate, reason), onSuccess: async () => { setReopenOpen(false); setActionError(null); await refresh(); }, onError: (error) => setActionError(getArabicApiErrorMessage(error)) });
  const requestClose = () => { const error = validateActualCash(actualCash); if (error) { setActionError(error); return; } setActionError(null); setConfirmClose(true); };

  const date = new Date(businessDate+"T12:00:00Z");
  const dateLabel = Number.isFinite(+date) ? date.toLocaleDateString("ar-EG-u-nu-latn",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}) : "اختر التاريخ";
  const stepDay = (step:number) => { if (!Number.isFinite(+date)) return; date.setUTCDate(date.getUTCDate()+step); setBusinessDate(date.toISOString().slice(0,10)); setActionError(null); };
  const preview=previewQuery.data, saved=storedQuery.data, closed=preview?.status==="CLOSED";
  const net=preview?.liveFinancials.netAfterSalaries;
  return <div dir="rtl" className="mx-auto w-full max-w-[1200px] space-y-4 print:max-w-none">
    <header className="space-y-3 print:hidden"><div className="flex items-center gap-2"><Button variant="outline" aria-label="اليوم السابق" onClick={()=>stepDay(-1)}><ChevronRight/></Button>
      <label className="relative flex min-h-11 items-center gap-2 rounded-full bg-surface-soft px-4 font-bold text-primary focus-within:ring-2"><CalendarDays size={17}/>{dateLabel}<Input aria-label="تاريخ العمل" type="date" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={businessDate} onClick={e=>e.currentTarget.showPicker?.()} onChange={e=>{setBusinessDate(e.target.value);setActionError(null);}}/></label>
      <Button variant="outline" aria-label="اليوم التالي" onClick={()=>stepDay(1)}><ChevronLeft/></Button></div><div className="flex flex-wrap items-center gap-3"><h2 className="text-2xl font-black">إقفال يوم {dateLabel}</h2>{!purged && preview && <StatusBadge tone={statusTone[preview.status]}>{closed?"مقفل":closingStatusLabels[preview.status]}</StatusBadge>}</div>
    </header>
    {purged ? <p>تم تنظيف بيانات هذا اليوم</p> : previewQuery.isPending ? <div role="status" aria-label="جارٍ احتساب معاينة الإغلاق..." className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({length:6},(_,i)=><div key={i} className="h-24 rounded-xl bg-surface-soft motion-safe:animate-pulse"/>)}</div> : previewQuery.isError ? <ErrorState error={previewQuery.error} onRetry={() => void previewQuery.refetch()} /> : <>
      {closed && saved && <Card className="space-y-2 p-5"><StatusBadge tone="success">مقفل</StatusBadge><p>النقدية الفعلية: {formatEgp(saved.actualCash)} · فرق النقدية: {formatEgp(saved.cashDifference)}</p><p>ملاحظات الإغلاق: {saved.notes || "—"}</p></Card>}
      {previewQuery.data.status !== "CLOSED" && <Card className="p-5"><div className="mb-3 flex items-center gap-3"><CalendarCheck className="text-rose-700" /><div><h2 className="font-black">تسجيل النقدية الفعلية</h2><p className="mt-1 text-xs text-stone-500">يفرض الخادم الحسابات والصلاحيات مرة أخرى داخل معاملة الإغلاق.</p></div></div><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm font-bold text-stone-700">النقدية المتوقعة<div className="mt-2 rounded-xl bg-stone-100 px-4 py-3 text-lg font-black">{formatEgp(previewQuery.data.liveFinancials.expectedCashBalance)}</div></label><label className="text-sm font-bold text-stone-700">النقدية الفعلية<MoneyInput className="mt-2 h-12 text-lg" value={actualCash} onChange={(event) => setActualCash(event.target.value)} /></label><label className="text-sm font-bold text-stone-700">فرق النقدية<div className={`mt-2 rounded-xl px-4 py-3 text-lg font-black ${calculateCashDifference(actualCash, previewQuery.data.liveFinancials.expectedCashBalance) === 0 ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>{formatEgp(calculateCashDifference(actualCash, previewQuery.data.liveFinancials.expectedCashBalance))}</div></label><label className="text-sm font-bold text-stone-700 sm:col-span-3">ملاحظات الإغلاق<Textarea rows={2} className="mt-2 min-h-0" maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label></div><div className="mt-3 flex justify-end"><Button size="lg" className="h-12 w-full sm:w-auto" onClick={requestClose} disabled={closeMutation.isPending}><LockKeyhole className="h-5 w-5" />إغلاق اليوم</Button></div></Card>}
      <div className="flex flex-wrap items-center gap-3">{previewQuery.data.status === "CLOSED" && <span className="flex items-center gap-2 text-sm font-bold text-emerald-800"><LockKeyhole className="h-4 w-4" />هذا التاريخ مقفل أمام التغييرات المالية.</span>}{owner && previewQuery.data.status === "CLOSED" && <Button variant="outline" onClick={() => setReopenOpen(true)}><RotateCcw className="h-4 w-4" />إعادة فتح اليوم</Button>}</div>
      {net!=null && <Card className="border-soft-border bg-surface-soft p-5"><p className="font-bold">صافي بعد المرتبات والبونص</p><strong className={"block text-3xl tabular-nums "+(Number(net)<0?"text-red-700":"text-emerald-700")}>{formatEgp(net)}</strong></Card>}
      <FinancialSummaryView summary={previewQuery.data.liveFinancials} compact dailyLayout deferred={previewQuery.data.debt?.creditMethodTotal} paymentNote={<div className="mt-3 rounded-xl bg-surface-soft p-3"><ClosingDebtSummary debt={closed?saved?.debt:previewQuery.data.debt} /></div>} />
      <section className="grid gap-4 lg:grid-cols-2"><Card className="min-w-0 p-4">{closed && saved?.salaryPaymentBreakdown ? <Totals title="الموظفون (المرتبات المصروفة)" column="الاسم" rows={(closed?saved?.salaryPaymentBreakdown??[]:[]).map(e=>[e.employeeName,Number(e.amount)])} total={Number((closed?saved?.salariesPaid:preview?.liveFinancials.salariesPaid)??0)} footer="إجمالي المرتبات"/> : <><h3 className="mb-3 text-lg font-black">الموظفون (المرتبات المصروفة)</h3><p>إجمالي المرتبات: {formatEgp(closed?saved?.salariesPaid:preview?.liveFinancials.salariesPaid)}</p><small className="text-muted">{closed?"تفصيل الموظفين غير مسجل لهذه اللقطة":"تفصيل الموظفين متاح في لقطة الإقفال."}</small></>}</Card>
      <Card className="min-w-0 p-4"><Totals title="البونص" column="الاسم" rows={((closed?saved?.bonusBreakdown:preview?.bonusBreakdown)??[]).map(e=>[e.employeeName,Number(e.amount)])} total={Number((closed?saved?.paidBonuses:preview?.liveFinancials.paidBonuses)??0)} footer="إجمالي البونص"/></Card></section>
      {actionError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-800">{actionError}</div>}
      {printError && <p role="status" className="text-sm text-amber-800">الإقفال محفوظ، لكن الطباعة لم تفتح. اضغط «طباعة» للمحاولة مرة أخرى.</p>}
      {storedQuery.isPending && previewQuery.data.status !== "OPEN" ? <LoadingState label="جارٍ تحميل لقطة الإغلاق المحفوظة..." /> : storedQuery.isError ? <ErrorState error={storedQuery.error} onRetry={() => void storedQuery.refetch()} /> : storedQuery.data ? <PrintableViewWrapper title="إعادة طباعة لقطة الإغلاق" allowReceipt={Boolean(storedQuery.data.closedAt)} receiptLabel="إيصال حراري" className="[&>div:first-child_button]:h-10 [&>div:first-child_button]:min-w-32 [&>div:first-child_button:last-child]:bg-primary [&>div:first-child_button:last-child]:text-white" onReceiptPrint={() => printSavedClosing(storedQuery.data!)}><DailyClosingReportView closing={storedQuery.data} /></PrintableViewWrapper> : null}
    </>}
    <ConfirmationDialog open={confirmClose} title="تأكيد إغلاق اليوم" description="سيتم حفظ اللقطة المالية وقفل جميع الحركات المالية لهذا التاريخ. راجع النقدية الفعلية قبل المتابعة." confirmLabel="تأكيد الإغلاق" busy={closeMutation.isPending} onOpenChange={setConfirmClose} onConfirm={() => closeMutation.mutate()} />
    <ReasonDialog open={reopenOpen} title="إعادة فتح تاريخ العمل" description="سيُفتح التاريخ للحركات المالية ويُحفظ السبب والمالك والوقت في سجل التدقيق. اللقطة السابقة تبقى للطباعة حتى إعادة الإغلاق." busy={reopenMutation.isPending} error={actionError} onOpenChange={(open) => { setReopenOpen(open); if (!open) setActionError(null); }} onConfirm={(reason) => reopenMutation.mutate(reason)} />
  </div>;
}
