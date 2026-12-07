import { useState } from "react";
import { useMutation,useQuery,useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogShell } from "@/components/shared/dialog-shell";
import { apiClient } from "@/lib/api/client";
import { getArabicApiErrorMessage } from "@/lib/api/errors";
import { formatArabicDateTime } from "@/lib/format";

const path="/api/v1/closings/monthly/record";
const labels={invoices:"الفواتير",expenses:"المصروفات",daily_closings:"الإقفالات اليومية"};
type Counts={counts:Record<string,number>;retained:number};
function Details({counts,retained}:Counts){
 const rows=Object.entries(labels).filter(([key])=>counts[key]>0);
 return <div className="space-y-1 text-sm">{rows.length ? rows.map(([key,label])=><p key={key}>{label}: {counts[key]}</p>) : <p>لا توجد بيانات تشغيلية في هذا الشهر</p>}
 {retained>0 && <strong>فواتير ستبقى لوجود مديونية أو مرتجع في شهر آخر: {retained}</strong>}</div>;
}
export function useMonthRecord(month:string,enabled=true){return useQuery({enabled,queryKey:["monthly-record",month],queryFn:async()=>(await apiClient.get<Partial<Counts>&{createdBy?:string;createdAt?:string;purged?:boolean;summary?:string;printedAt?:string;purgedAt?:string;purgedBy?:string}>(path,{params:{month}})).data});}
export function MonthlyRecord({month}:{month:string}){
 const owner=useAuth().hasAnyRole(["OWNER"]),client=useQueryClient(),[open,setOpen]=useState(false),[word,setWord]=useState("");
 const state=useMonthRecord(month);
 const action=useMutation({mutationFn:(purge:boolean)=>apiClient.post(path+(purge?"/purge":""),purge?{word}:null,{params:{month}}),onSuccess:async()=>{
   setOpen(false);setWord("");await client.invalidateQueries();
 }});
 if(state.isError)return <p className="print:hidden" role="alert">{getArabicApiErrorMessage(state.error)}</p>;
 const s=state.data;
 if(!s)return null;
 if(s.purged)return null;
 return <section className="mx-auto max-w-[1200px] space-y-2 print:hidden">{s.createdAt && <p>محفوظ · {formatArabicDateTime(s.createdAt)} {s.purged && <b>مُنظَّف</b>}</p>}
 {owner&&!s.purged && <Button disabled={action.isPending} onClick={()=>action.mutate(false)}>حفظ لقطة الشهر</Button>}
 {owner&&s.createdAt&&!s.purged && <Button variant="outline" disabled={!s.printedAt} onClick={()=>{setWord("");setOpen(true);}}>حذف بيانات الشهر</Button>}
 {action.isError && !open && <p role="alert">{getArabicApiErrorMessage(action.error)}</p>}
 <DialogShell open={open} onOpenChange={setOpen} title={"حذف بيانات "+month} description="لا يمكن التراجع عن الحذف من التطبيق. سيُصدّر الملف أولاً.">
 {s.counts && <Details counts={s.counts} retained={s.retained??0}/>}
 <p>سيبقى: الموظفون والمرتبات والمديونيات والعملاء والأصناف والمجموعات وأرصدة المخزون</p>
 <label>اكتب حذف للتأكيد<Input value={word} onChange={e=>setWord(e.target.value)}/></label>
 {action.isError && <p role="alert">{getArabicApiErrorMessage(action.error)}</p>}
 <Button variant="destructive" disabled={word!=="حذف"||action.isPending} onClick={()=>action.mutate(true)}>تأكيد الحذف النهائي</Button></DialogShell></section>;
}
