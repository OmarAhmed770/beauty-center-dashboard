import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Search, Users, Wallet, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DialogShell } from "@/components/shared/dialog-shell";
import { apiClient } from "@/lib/api/client";
import { getArabicApiErrorMessage } from "@/lib/api/errors";
import { formatMoney } from "@/lib/format";
import { searchPaymentMethods } from "@/features/payment-methods/api";
import { useBusinessProfile } from "@/features/business/currency-context";
import { escapePrintHtml, printMoney, thermalHeader, thermalPrintStyles, printThermalHtml } from "@/lib/thermal-print";

interface Debt {id:number; customer_id:number; name:string; phone:string; daily_no?:number; invoice_number:string; business_date:string; total_amount:number; remaining:number; status:string}
interface Entry {id:number|null; amount:number; paid_at:string; paid_by:string; method:string|null; remaining_after:number; cancelled:boolean; cancel_reason?:string; note?:string}
const api="/api/v1/debts";
const outstanding=(d:Debt)=>d.status==="OPEN"?Number(d.remaining):0;
const balance=(value:number)=><b className={value>0?"text-red-700":"text-emerald-700"}>{formatMoney(-value)}</b>;

export default function DebtsPage() {
  const [term,search]=useState(""),[filter,setFilter]=useState("OPEN");
  // Keep the payment receipt accessible when settlement moves its invoice out of the open filter.
  const [reviewId,review]=useState<number|null>(null);
  const matches=(d:Debt)=>!filter || d.status===filter || d.id===reviewId;
  const query=useQuery({queryKey:["debts"],queryFn:async()=>(await apiClient.get<Debt[]>(api)).data});
  const debts=query.data??[], open=debts.filter(d=>d.status==="OPEN"), groups=new Map<number,Debt[]>();
  for(const d of debts) groups.set(d.customer_id,[...(groups.get(d.customer_id)??[]),d]);
  const visible=Array.from(groups.values()).filter(all=>all.some(matches)&&(all[0].name+" "+all[0].phone).includes(term.trim()));
  const grid="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 md:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_20px]";
  return <main className="mx-auto w-full max-w-[1200px] space-y-4" dir="rtl">
    <div className="grid max-w-xl grid-cols-2 gap-3">
      <Card className="p-4"><Wallet className="mb-2 size-5 text-primary"/><small>إجمالي المديونيات المستحقة</small><strong className="block text-xl text-red-700">{formatMoney(open.reduce((a,d)=>a+outstanding(d),0))}</strong></Card>
      <Card className="p-4"><Users className="mb-2 size-5 text-primary"/><small>عدد العملاء المدينين</small><strong className="block text-xl">{new Set(open.map(d=>d.customer_id)).size}</strong></Card></div>
    <div className="flex flex-wrap items-center gap-3"><label className="relative w-full max-w-sm"><Search aria-hidden className="absolute right-3 top-3 size-5 text-muted"/><Input className="h-11 pr-10" aria-label="بحث بالاسم أو الهاتف" placeholder="بحث بالاسم أو الهاتف" value={term} onChange={e=>search(e.target.value)}/></label>
      <div role="group" aria-label="حالة المديونية" className="flex gap-1 rounded-full border bg-white p-1">{[["OPEN","مفتوحة"],["SETTLED","مسددة"],["","الكل"]].map(([value,label])=><button key={value} aria-pressed={filter===value} className={"min-h-10 rounded-full px-4 font-bold "+(filter===value?"bg-primary text-white":"text-muted hover:bg-surface-soft")} onClick={()=>setFilter(value)}>{label}</button>)}</div>
      {query.isSuccess && <small>{visible.length} عملاء</small>}</div>
    <section className="overflow-hidden rounded-2xl border bg-white">
    <div className={grid+" hidden bg-surface-soft py-3 text-sm font-bold text-muted md:grid"}><span>رقم العميل / الاسم</span><span>عدد الفواتير المفتوحة</span><span title="تاريخ آخر فاتورة مديونية">آخر فاتورة</span><span>المتبقي</span></div>
    {query.isPending ? <div role="status" aria-label="جارٍ التحميل" className="space-y-3 p-4">{[1,2,3].map(n=><div key={n} className="h-12 animate-pulse rounded-lg bg-surface-soft"/>)}</div> : query.isError ? <p className="p-4" role="alert">{getArabicApiErrorMessage(query.error)}</p> :
      visible.map(all=>{
        const c=all[0], rows=all.filter(matches), total=all.reduce((a,d)=>a+outstanding(d),0);
        return <details key={c.customer_id} className="group border-t"><summary className={grid+" min-h-16 cursor-pointer list-none py-2 hover:bg-surface-soft [&::-webkit-details-marker]:hidden"}>
          <span className="min-w-0 break-words"><strong>{c.name}</strong> <small className="text-muted">#{c.customer_id}</small><small className="block text-muted"><bdi>{c.phone}</bdi></small></span>
          <span><small className="md:hidden">فواتير مفتوحة: </small>{all.filter(d=>d.status==="OPEN").length}</span><bdi className="text-sm text-muted">{all.reduce((last,d)=>d.business_date>last?d.business_date:last,c.business_date)}</bdi>
          <span>{total?balance(total):all.every(d=>d.status==="CANCELLED")?"ملغاة":<b className="text-emerald-700">مسدد</b>}</span><ChevronDown aria-hidden className="size-4 group-open:rotate-180"/></summary>
          <div className="bg-surface-soft p-3"><p className="mb-2 font-bold">إجمالي المتبقي على العميل: {balance(total)}</p>
          {rows.map(d=><DebtRow key={d.id} d={d} onReview={review}/>)}</div></details>;
      })}
    {query.isSuccess && !visible.length && <div className="grid justify-items-center gap-2 p-10 text-muted"><ReceiptText aria-hidden/>{term.trim()||filter==="SETTLED"?"لا نتائج":"لا توجد مديونيات مفتوحة"}</div>}</section>
  </main>;
}

function DebtRow({d,onReview}:{d:Debt;onReview:(id:number|null)=>void}) {
  const client=useQueryClient(), {profile}=useBusinessProfile();
  const [mode,setMode]=useState<"pay"|"history"|null>(null),[amount,setAmount]=useState(""),[method,setMethod]=useState(""),[note,setNote]=useState("");
  const [cancel,setCancel]=useState<number|null>(null),[reason,setReason]=useState(""),[printError,setPrintError]=useState(false);
  const code=d.daily_no??d.invoice_number, path=api+"/"+d.id;
  const history=useQuery({queryKey:["debts",d.id,"history"],enabled:mode==="history",queryFn:async()=>(await apiClient.get<Entry[]>(path+"/history")).data});
  const methods=useQuery({queryKey:["payment-methods","debt"],enabled:mode==="pay",queryFn:()=>searchPaymentMethods({active:true,size:100})});
  const update=useMutation({mutationFn:async()=>{if(cancel!==null) await apiClient.post(path+"/payments/"+cancel+"/cancel",{reason}); else await apiClient.post(path+"/payments",{amount,paymentMethodId:Number(method),note});},
    onSuccess:async()=>{onReview(d.id);setCancel(null);setReason("");setAmount("");setNote("");setMode("history");await Promise.all(["debts","invoices","daily-closings"].map(k=>client.invalidateQueries({queryKey:[k]})));}});
  const receipt=async(p:Entry)=>{
    const fields=[["العميل",d.name],["الهاتف",d.phone],["التاريخ والوقت",new Intl.DateTimeFormat("ar-EG-u-nu-latn",{dateStyle:"short",timeStyle:"medium",timeZone:"Africa/Cairo"}).format(new Date(p.paid_at))],["كود الفاتورة",code],["المدفوع",printMoney(p.amount)],["المتبقي بعد السداد",printMoney(p.remaining_after)],["طريقة الدفع",p.method],["بواسطة",p.paid_by]];
    try {setPrintError(false);await printThermalHtml('<html dir="rtl"><head><style>'+thermalPrintStyles+'</style></head><body><section class="slip">'+thermalHeader(profile?.logoDataUrl,"إيصال سداد")+'<table>'+fields.map(([k,v])=>'<tr><th>'+escapePrintHtml(k)+'</th><td>'+escapePrintHtml(v)+'</td></tr>').join("")+'</table></section></body></html>',"إيصال سداد");} catch {setPrintError(true);}
  };
  return <article className="grid grid-cols-2 items-center gap-3 border-t bg-white p-3 md:grid-cols-[1fr_1fr_1fr_1fr_auto] [&_small]:block [&_small]:text-muted"><div><small>كود الفاتورة</small><strong>{code}</strong><small>{d.business_date}</small></div>
    <div><small>إجمالي الفاتورة</small>{formatMoney(d.total_amount)}</div><div><small>المدفوع</small>{formatMoney(d.total_amount-d.remaining)}</div>
    <div><small>المتبقي</small>{balance(outstanding(d))} <span className="rounded-full bg-surface-soft px-2 text-xs font-bold">{d.status==="SETTLED"?"مسدد":d.status==="CANCELLED"?"ملغاة":"آجل"}</span></div>
    <div className="col-span-2 flex flex-wrap gap-2 md:col-span-1 [&_button]:min-h-10">{d.status==="OPEN" && <Button onClick={()=>{update.reset();setMode("pay");}}>سداد</Button>}<Button variant="outline" onClick={()=>{update.reset();setMode("history");}}>السجل</Button></div>
    <DialogShell open={!!mode} title={mode==="pay"?"سداد مديونية":"سجل السداد"} onOpenChange={()=>{if(!update.isPending){onReview(null);setMode(null);setCancel(null);setReason("");}}}>
      {mode==="pay"?<form className="space-y-3" onSubmit={e=>{e.preventDefault();if(!update.isPending)update.mutate();}}>
        <p className="rounded-lg bg-surface-soft p-3 font-bold text-red-700">المتبقي: {formatMoney(d.remaining)}</p><label>المبلغ<Input type="number" min="0.01" max={d.remaining} step="0.01" required value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <label>طريقة الدفع<Select required value={method} onChange={e=>setMethod(e.target.value)}><option value="">اختر</option>{methods.data?.content.map(m=><option key={m.id} value={m.id}>{m.displayNameArabic}</option>)}</Select></label>
        {methods.isError && <p role="alert">{getArabicApiErrorMessage(methods.error)}</p>}<label>ملاحظة اختيارية<Input maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><Button disabled={update.isPending}>تأكيد السداد</Button>
      </form>:<div className="max-h-[75vh] space-y-3 overflow-y-auto pe-1">
        <header className="rounded-xl bg-surface-soft p-3"><strong>{d.name}</strong> · فاتورة <bdi>{code}</bdi> · <bdi>{d.business_date}</bdi>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-sm"><div><dt>إجمالي الفاتورة</dt><dd>{formatMoney(d.total_amount)}</dd></div><div><dt>المدفوع حتى الآن</dt><dd>{formatMoney(d.total_amount-d.remaining)}</dd></div><div><dt>المتبقي</dt><dd>{d.remaining?balance(d.remaining):<b className="text-emerald-700">مسدد</b>}</dd></div></dl></header>
        {history.isError && <p role="alert">{getArabicApiErrorMessage(history.error)}</p>}
        {history.data?.map((p,i)=><div key={p.id??"initial-"+i} className={"flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 "+(p.cancelled?"opacity-65":"")}><div>
          <span className={"rounded-full px-2 py-1 text-xs "+(p.id==null?"bg-gray-100":"bg-surface-soft text-primary")}>{p.id==null?"دفعة عند البيع":"سداد"}</span> <strong>{formatMoney(p.amount)}</strong>
          <p className="mt-2 text-sm text-muted">{p.method??"—"} · {new Intl.DateTimeFormat("ar-EG-u-nu-latn",{dateStyle:"short",timeStyle:"short",timeZone:"Africa/Cairo"}).format(new Date(p.paid_at))}</p><small className="text-muted">{p.paid_by}</small>
          {p.note?.trim() && <p className="text-sm text-muted">ملاحظة: {p.note}</p>}{p.cancelled && <p><span className="rounded-full bg-red-50 px-2 text-red-700">ملغاة</span> {p.cancel_reason}</p>}</div>
          {p.id!=null && !p.cancelled && <div className="flex flex-wrap gap-2 [&_button]:h-9 [&_button]:min-h-9"><Button variant="outline" onClick={()=>void receipt(p)}>طباعة إيصال سداد</Button>{d.status!=="CANCELLED" && <Button className="text-red-700" variant="outline" onClick={()=>{setCancel(p.id);setReason("");}}>إلغاء الدفعة</Button>}</div>}</div>)}
      {cancel!==null && <label>سبب الإلغاء<Input maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/><Button disabled={!reason.trim()||update.isPending} onClick={()=>update.mutate()}>تأكيد الإلغاء</Button></label>}</div>}
      {update.isError && <p role="alert">{getArabicApiErrorMessage(update.error)}</p>}{printError && <p role="status">تعذرت الطباعة؛ الدفعة محفوظة.</p>}
    </DialogShell></article>;
}
