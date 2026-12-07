import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DialogShell } from "@/components/shared/dialog-shell";
import { LoadingState } from "@/components/shared/loading-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { catalogKeys } from "@/features/catalog/api";
import { hairKeys, listStockLines, saveStockLine } from "./api";
import type { HairConfiguration } from "./types";
import { getArabicApiErrorMessage } from "@/lib/api/errors";

export function HairPage() {
  const cache = useQueryClient();
  const query = useQuery({ queryKey: [...hairKeys.all, "stock-lines"], queryFn: () => listStockLines() });
  const rows = query.data ?? [];
  const [editing, setEditing] = useState<HairConfiguration | "new" | null>(null);
  const [type, setType] = useState(""), [length, setLength] = useState("");
  const [grams, setGrams] = useState(""), [alert, setAlert] = useState(""), [add, setAdd] = useState(false);
  const save = useMutation({ mutationFn: ({ id, data }: { id?: number; data: Parameters<typeof saveStockLine>[1] }) => saveStockLine(id, data),
    onSuccess: async () => { setEditing(null); await Promise.all([cache.invalidateQueries({queryKey:hairKeys.all}), cache.invalidateQueries({queryKey:catalogKeys.all})]); } });
  function open(row?: HairConfiguration) {
    save.reset(); setEditing(row ?? "new"); setType(row?.brand ?? ""); setLength(row?.length === "—" ? "" : row?.length ?? "");
    setGrams(row ? String(Number(row.availableStockGrams)) : ""); setAlert(row?.alertGrams == null ? "" : String(Number(row.alertGrams))); setAdd(false);
  }
  if (query.isPending) return <LoadingState label="جارٍ تحميل مخزون الشعر..." />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const error = save.isError && <p role="alert">{getArabicApiErrorMessage(save.error)}</p>;
  return <section className="space-y-3" dir="rtl">
    <Button onClick={() => open()}>إضافة إعداد</Button>
    {!editing && error}
    {!rows.length && <p>لا يوجد مخزون شعر مسجل.</p>}
    {rows.map(row => <article key={row.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-3">
      <strong>{row.hairItemNameArabic}</strong><span>{Number(row.availableStockGrams)} جم</span>
      {!row.active ? <span>غير نشط</span> : row.alertGrams != null && Number(row.availableStockGrams) <= Number(row.alertGrams) && <span>المخزون منخفض</span>}
      <Button variant="outline" onClick={() => open(row)}>تعديل الرصيد</Button>
      <Button variant="ghost" disabled={save.isPending} onClick={() => {
        if (!row.active || window.confirm("تعطيل هذا الإعداد وإخفاؤه من الأوردرات الجديدة؟"))
          save.mutate({id: row.id, data:{active: !row.active}});
      }}>{row.active ? "تعطيل" : "تفعيل"}</Button>
    </article>)}
    <DialogShell open={editing !== null} title={editing === "new" ? "إضافة إعداد" : "تعديل الرصيد"} onOpenChange={() => setEditing(null)}>
      <form className="grid gap-4" onSubmit={event => { event.preventDefault(); save.mutate({id: editing && editing !== "new" ? editing.id : undefined,
        data: {type, length, grams, add, ...(alert ? {alertGrams:alert} : {})}}); }}>
        <label>النوع<Input list="hair-types" placeholder="اختر أو اكتب نوع آخر" maxLength={65} required readOnly={editing !== "new"} value={type} onChange={e => setType(e.target.value)} /></label>
        <datalist id="hair-types">{[...new Set(["أفيز أحمر","أفيز أبيض","أفيز أسود","بلوند", ...rows.map(r=>r.brand)])].map(v=><option key={v} value={v} />)}</datalist>
        <label>الطول (اختياري)<Input list="hair-lengths" placeholder="اختر أو اكتب طول آخر" maxLength={40} readOnly={editing !== "new"} value={length} onChange={e => setLength(e.target.value)} /></label>
        <datalist id="hair-lengths">{[...new Set(["60","70","80","90","متر", ...rows.map(r=>r.length).filter(v=>v!=="—")])].map(v=><option key={v} value={v} />)}</datalist>
        {editing !== "new" && <Select aria-label="طريقة تعديل الرصيد" value={add ? "add":"set"} onChange={e=>{setAdd(e.target.value==="add");setGrams("");}}><option value="set">تحديد الرصيد</option><option value="add">إضافة جرامات للرصيد</option></Select>}
        <label>الجرامات<Input type="number" required min="0" step=".001" value={grams} onChange={e=>setGrams(e.target.value)} /></label>
        <label>تنبيه انخفاض المخزون (اختياري)<Input type="number" min="0" step=".001" value={alert} onChange={e=>setAlert(e.target.value)} /></label>
        {error}<Button type="submit" disabled={save.isPending}>حفظ</Button>
      </form>
    </DialogShell>
  </section>;
}
