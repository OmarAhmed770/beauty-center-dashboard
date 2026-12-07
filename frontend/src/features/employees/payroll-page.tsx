import { useBusinessDate } from "@/lib/business-day";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DateRangeFilter, useBusinessRange } from "@/components/shared/date-range-filter";
import { DialogShell } from "@/components/shared/dialog-shell";
import { FormField, FormServerError } from "@/components/shared/form-field";
import { MoneyInput } from "@/components/shared/money-input";
import { PageHeader } from "@/components/shared/page-header";
import { DataTableWrapper, tableStyles } from "@/components/shared/data-table-wrapper";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { employeeKeys } from "@/features/employees/api";
import { payTypeLabels } from "@/features/employees/model";
import { getPayrollEmployees, getSalaryHistory, paySalary, payrollKeys, previewSalary, type PayrollPreview } from "@/features/employees/payroll-api";
import { getArabicApiErrorMessage } from "@/lib/api/errors";
import { invalidateFinancialViews } from "@/lib/financial-query-invalidation";
import { formatArabicDate, formatArabicDateTime, formatMoney } from "@/lib/format";

export function PayrollPage() {
  const [selected, setSelected] = useState<PayrollPreview | null>(null);
  const [range, setRange] = useBusinessRange("CURRENT_MONTH");
  const [employeeId, setEmployeeId] = useState("");
  const [page, setPage] = useState(0);
  const [success, setSuccess] = useState("");
  const employees = useQuery({ queryKey: [...payrollKeys.all, "employees"], queryFn: getPayrollEmployees });
  const filters = { employeeId: employeeId ? Number(employeeId) : undefined, fromDate: range.from, toDate: range.to, page, size: 20 };
  const history = useQuery({ queryKey: [...payrollKeys.all, "history", filters], queryFn: () => getSalaryHistory(filters) });
  return <div className="space-y-6">
    <PageHeader title="المرتبات" description="راجع الحضور واصرف المرتب نقدًا؛ يظهر الصرف في يوم الدفع مرة واحدة." />
    {success && <p role="status" className="rounded-xl bg-success/10 p-3 text-success">{success}</p>}
    {employees.isPending ? <LoadingState /> : employees.isError ? <ErrorState error={employees.error} onRetry={() => void employees.refetch()} /> : employees.data.length === 0 ? <Card className="p-5">لا يوجد موظفون نشطون.</Card> : <section aria-label="مرتبات الموظفين" className="space-y-3">{employees.data.map((row) => <Card key={row.employee.id} className="flex flex-wrap items-center justify-between gap-4 p-4"><div className="min-w-0"><h2 className="font-black">{row.employee.name}</h2><p className="text-sm text-muted">{payTypeLabels[row.employee.payType ?? "DAILY"]} · {formatMoney(row.employee.payRate ?? row.employee.defaultDailyWage)}</p><p className="text-xs text-muted">آخر صرف: {row.lastPaymentAt ? formatArabicDateTime(row.lastPaymentAt) : "لم يُصرف بعد"}</p></div><div><p className="text-sm">المستحق للفترة: <bdi className="font-bold">{formatMoney(row.finalAmount)}</bdi></p><p className="text-xs text-muted">{formatArabicDate(row.periodFrom)} — {formatArabicDate(row.periodTo)}</p>{row.unmarkedDays > 0 && <p className="text-xs text-amber-800">{row.unmarkedDays} أيام لم يُسجل حضورها</p>}{row.overlappingPayment && <p className="text-xs text-amber-800">الفترة تتداخل مع صرف سابق</p>}</div><Button aria-label={`صرف مرتب ${row.employee.name}`} onClick={() => { setSuccess(""); setSelected(row); }}>صرف<span className="sr-only"> مرتب {row.employee.name}</span></Button></Card>)}</section>}
    <section className="space-y-3"><h2 className="text-lg font-black">سجل صرف المرتبات</h2><DateRangeFilter value={range} onChange={(next) => { setRange(next); setPage(0); }} /><FormField label="الموظف" htmlFor="salary-filter-employee"><Select id="salary-filter-employee" value={employeeId} onChange={(event) => { setEmployeeId(event.target.value); setPage(0); }}><option value="">كل الموظفين</option>{employees.data?.map((row) => <option key={row.employee.id} value={row.employee.id}>{row.employee.name}</option>)}</Select></FormField>
      {history.isPending ? <LoadingState /> : history.isError ? <ErrorState error={history.error} onRetry={() => void history.refetch()} /> : history.data.content.length === 0 ? <Card className="p-5">لا توجد مرتبات مصروفة في الفترة.</Card> : <><DataTableWrapper label="سجل صرف المرتبات"><thead className={tableStyles.head}><tr><th>التاريخ</th><th>الموظف / النوع</th><th>الفترة</th><th>الحضور / الغياب</th><th>المبلغ</th><th>ملاحظات / بواسطة</th></tr></thead><tbody className={tableStyles.body}>{history.data.content.map((payment) => <tr key={payment.id}><td>{formatArabicDateTime(payment.paidAt)}</td><td>{payment.employeeName}<p className="text-xs text-muted">{payTypeLabels[payment.payType]}</p></td><td>{formatArabicDate(payment.periodFrom)} — {formatArabicDate(payment.periodTo)}</td><td>{payment.presentDays} حاضر / {payment.absentDays} غائب</td><td>{formatMoney(payment.amount)}</td><td className="whitespace-pre-wrap">{payment.note || "—"}<p className="text-xs text-muted">{payment.paidBy}</p></td></tr>)}</tbody></DataTableWrapper><PaginationControls page={history.data.page} totalPages={history.data.totalPages} totalElements={history.data.totalElements} onPageChange={setPage} /></>}
    </section>
    {selected && <SalaryDialog key={selected.employee.id} initial={selected} onClose={() => setSelected(null)} onPaid={() => { setSelected(null); setSuccess("تم صرف المرتب وحفظه في سجل الموظف والكاش."); }} />}
  </div>;
}

function SalaryDialog({ initial, onClose, onPaid }: { initial: PayrollPreview; onClose: () => void; onPaid: () => void }) {
  const today = useBusinessDate();
  const client = useQueryClient();
  const [from, setFrom] = useState(initial.periodFrom);
  const [to, setTo] = useState(initial.periodTo);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  const [validation, setValidation] = useState("");
  const preview = useQuery({ queryKey: [...payrollKeys.all, "preview", initial.employee.id, from, to], queryFn: () => previewSalary(initial.employee.id, from, to), enabled: Boolean(from && to && from <= to) });
  const row = preview.data;
  const needsConfirmation = Boolean(row && (row.legacyPaymentsPresent || (row.employee.payType !== "DAILY" && row.overlappingPayment)));
  const mutation = useMutation({ mutationFn: () => paySalary({ employeeId: initial.employee.id, periodFrom: from, periodTo: to, ...(amount ? { amount } : {}), note: note || undefined, confirmOverlap: confirmed, clientRequestId: requestId }), onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: payrollKeys.all }), client.invalidateQueries({ queryKey: employeeKeys.all }), invalidateFinancialViews(client)]); onPaid(); } });
  const submit = (event: React.FormEvent) => { event.preventDefault(); if (mutation.isPending || !row || preview.isFetching || row.correctionRequired) return; if (needsConfirmation && !confirmed) { setValidation("راجع الصرف السابق وأكّد المتابعة."); return; } if (amount && (!/^\d{1,17}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0)) { setValidation("أدخل مبلغًا أكبر من صفر بمنزلتين عشريتين بحد أقصى."); return; } setValidation(""); mutation.mutate(); };
  const changeDate = (set: (value: string) => void, value: string) => { set(value); setConfirmed(false); setAmount(""); setValidation(""); };
  return <DialogShell open title={`صرف مرتب ${initial.employee.name}`} onOpenChange={(open) => { if (!open && !mutation.isPending) onClose(); }} footer={<><Button variant="outline" disabled={mutation.isPending} onClick={onClose}>رجوع</Button><Button form="salary-payment" type="submit" disabled={mutation.isPending || !row || preview.isFetching || Boolean(row.correctionRequired) || (row.employee.payType === "DAILY" && row.presentDays === 0)}>{mutation.isPending ? "جارٍ الصرف..." : "تأكيد الصرف النقدي"}</Button></>}>
    <form id="salary-payment" className="space-y-4" onSubmit={submit}><div className="grid gap-3 sm:grid-cols-2"><FormField label="من تاريخ" htmlFor="salary-from"><Input id="salary-from" type="date" max={today} value={from} onChange={(event) => changeDate(setFrom, event.target.value)} required /></FormField><FormField label="إلى تاريخ" htmlFor="salary-to"><Input id="salary-to" type="date" max={today} min={from} value={to} onChange={(event) => changeDate(setTo, event.target.value)} required /></FormField></div>
      {preview.isPending || preview.isFetching ? <LoadingState /> : preview.isError ? <ErrorState error={preview.error} /> : row && <><dl className="grid grid-cols-2 gap-3 rounded-xl bg-surface-soft p-3">{[["أيام الحضور المستحقة", row.presentDays], ["أيام الغياب", row.absentDays], ["لم يُسجل", row.unmarkedDays], ["أيام مصروفة سابقًا", row.alreadyPaidDays], ["الأجر قبل الخصم", formatMoney(row.gross)], ["خصم الغياب" + (row.dayValue != null ? ` (${row.absentDays} × ${formatMoney(row.dayValue)})` : ""), formatMoney(row.absenceDeduction)], ["خصومات يدوية", formatMoney(row.manualDeductions ?? 0)], ["سلف الفترة (في كشف الحساب)", formatMoney(row.advances ?? 0)], ["بونص الفترة (في كشف الحساب)", formatMoney(row.commissions ?? 0)], ["المبلغ المحسوب", formatMoney(row.finalAmount)]].map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>{row.unmarkedDays > 0 && <p className="text-sm text-amber-800">{row.unmarkedDays} أيام بدون تسجيل؛ لم تُحسب غيابًا.</p>}{needsConfirmation && <label className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />{row.legacyPaymentsPresent ? "توجد دفعات قديمة غير مرتبطة بأيام حضور. راجعتها وأؤكد عدم تكرار الصرف." : "الفترة تتداخل مع مرتب مصروف سابقًا. راجعت السجل وأوافق صراحة على الصرف مرة أخرى."}</label>}</>}
      <FormField label="تعديل المبلغ النهائي (اختياري)" htmlFor="salary-amount"><MoneyInput id="salary-amount" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={row ? String(row.finalAmount) : ""} /></FormField>
      <FormField label={amount && Number(amount) !== Number(row?.finalAmount) ? "سبب تعديل المبلغ" : "ملاحظة (اختياري)"} htmlFor="salary-note"><Textarea id="salary-note" required={!!amount && Number(amount) !== Number(row?.finalAmount)} value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} /></FormField>
      <p className="text-xs text-muted">الصرف نقدي بتاريخ اليوم؛ لا تسجّل نفس المرتب كمصروف مرة ثانية. في الأجر اليومي تُعلّم كل أيام الحضور المستحقة بالفترة كمصروفة، حتى عند تعديل المبلغ.</p>
      <FormServerError message={row?.correctionRequired || validation || (mutation.isError ? getArabicApiErrorMessage(mutation.error) : undefined)} />
    </form>
  </DialogShell>;
}
