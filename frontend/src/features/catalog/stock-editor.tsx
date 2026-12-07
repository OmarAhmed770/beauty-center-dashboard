import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";
import type { CatalogStock, StockInput } from "./types";

const text = (value: number | string | null | undefined) => value == null ? "" : String(value);
const quantity = /^-?\d{1,16}(?:\.\d{1,3})?$/;

export function useStockEditor(open: boolean, original?: CatalogStock | null, hair = false) {
  const { user } = useAuth();
  const allowed = user?.roles.some(role => ["OWNER", "ADMIN"].includes(role));
  const [on, setOn] = useState(false);
  const [qty, setQty] = useState("");
  const [low, setLow] = useState("");
  const [add, setAdd] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    setOn(original?.trackStock ?? false);
    setQty(text(original?.stockQty)); setLow(text(original?.lowStockLevel));
    setAdd(false); setError("");
  }, [open, original]);

  function submit(save: (input?: StockInput) => void) {
    setError("");
    if (!allowed || hair || (!on && !original?.trackStock)) return save();
    if (!on) return save({ trackStock: false });
    const changedQty = add ? qty !== "" : qty !== text(original?.stockQty);
    if ((!add || changedQty) && (!quantity.test(qty) || (add && Number(qty) <= 0)))
      return setError("أدخل كمية صحيحة حتى ثلاث منازل عشرية.");
    if (low !== "" && (!quantity.test(low) || Number(low) < 0)) return setError("حد التنبيه لازم يكون صفر أو أكبر.");
    if (on === original?.trackStock && !changedQty && low === text(original?.lowStockLevel)) return save();
    save({ trackStock: true, lowStockLevel: low || undefined, ...(changedQty
      ? add ? { addQty: qty } : { stockQty: qty, expectedQty: text(original?.stockQty) || undefined } : {}) });
  }
  const fields = !allowed ? null : hair
    ? <p className="text-sm text-muted sm:col-span-2">مخزون الشعر بالجرام من إعدادات الشعر.</p>
    : <fieldset className="space-y-2 sm:col-span-2">
        <label className="flex min-h-11 items-center gap-2 font-bold"><input type="checkbox" checked={on} onChange={e => setOn(e.target.checked)} />تتبع المخزون</label>
        {on && <>
          {original?.stockQty != null && <label className="flex items-center gap-2"><input type="checkbox" checked={add}
            onChange={e => { setAdd(e.target.checked); setQty(e.target.checked ? "" : text(original.stockQty)); }} />إضافة كمية للرصيد الحالي ({text(original.stockQty)})</label>}
          <label className="block">{add ? "الكمية المضافة" : "كمية المخزون"}<Input type="number" step="0.001" inputMode="decimal" dir="ltr" value={qty} onChange={e => setQty(e.target.value)} /></label>
          <label className="block">حد تنبيه انخفاض المخزون (اختياري)<Input type="number" min="0" step="0.001" inputMode="decimal" dir="ltr" value={low} onChange={e => setLow(e.target.value)} /></label>
        </>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </fieldset>;
  return { fields, submit };
}
