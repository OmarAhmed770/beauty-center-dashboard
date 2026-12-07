import { demoMode } from "@/lib/demo-mode";
import { MobileInput } from "@/components/shared/mobile-input";
import { cleanMobile, validMobile, mobileMessage } from "@/lib/egyptian-mobile";
import { useBusinessDate } from "@/lib/business-day";
import { CheckCircle2, Minus, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { FormField, FormServerError } from "@/components/shared/form-field";
import { LoadingState } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { DialogShell } from "@/components/shared/dialog-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useBusinessProfile } from "@/features/business/currency-context";
import { catalogKeys, searchCatalogItems } from "@/features/catalog/api";
import type { CatalogItem } from "@/features/catalog/types";
import { hairKeys, previewHairCalculation, searchHairConfigurations } from "@/features/hair/api";
import type { HairConfiguration, HairCalculationPreview } from "@/features/hair/types";
import { paymentMethodKeys, searchPaymentMethods } from "@/features/payment-methods/api";
import { createQuickOrder, getInvoice, invoiceKeys } from "@/features/sales/api";
import { printOrderSlips } from "@/features/sales/order-slips";
import type { InvoiceDepartmentQueue, QuickOrderInput } from "@/features/sales/types";
import { getArabicApiErrorMessage } from "@/lib/api/errors";
import { invalidateFinancialViews } from "@/lib/financial-query-invalidation";
import { formatMoney, formatQuantity } from "@/lib/format";
import "./simple-order-page.css";


interface OrderLine {
  key: string;
  catalogItemId: number;
  quantity: string;
  hairConfigurationId: string;
  hairGrams: string;
  customerAmount?: string;
}

interface FormErrors {
  lines?: string;
  paymentMethod?: string;
  customerPhone?: string;
}

function requestId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `order-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function positiveWholeNumber(value: string): number {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : 0;
}

function minimumHairGrams(configuration: HairConfiguration | undefined): number {
  return Math.max(1, positiveWholeNumber(String(configuration?.minimumQuantity ?? "")) || 1);
}

function hasFractionalQuantity(value: string): boolean {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && !Number.isInteger(number);
}


export function SimpleOrderPage() {
  const today = useBusinessDate();
  const queryClient = useQueryClient();
  const { profile } = useBusinessProfile();
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [hairEntry, setHairEntry] = useState<OrderLine | null>(null);
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [deferred, setDeferred] = useState(false);
  const [paidNow, setPaidNow] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string>();
  const [savedOrderNumber, setSavedOrderNumber] = useState<string>();
  const [savedOrderId, setSavedOrderId] = useState<number>();
  const [savedQueues, setSavedQueues] = useState<InvoiceDepartmentQueue[]>([]);
  const [stockWarnings, setStockWarnings] = useState<string[]>([]);
  const [printWarning, setPrintWarning] = useState<string>();
  const [printing, setPrinting] = useState(false);
  const [clientRequestId, setClientRequestId] = useState(requestId);

  const catalogQuery = useQuery({
    queryKey: catalogKeys.items({ active: true, quickOrder: true }),
    queryFn: async () => {
      const first = await searchCatalogItems({ active: true, page: 0, size: 100 });
      const content = [...first.content];
      for (let page = 1; page < first.totalPages; page += 1) {
        const next = await searchCatalogItems({ active: true, page, size: 100 });
        content.push(...next.content);
      }
      return { ...first, content };
    },
    // Badges share stock with other tills and can change after a cancellation.
    staleTime: 0,
  });
  const paymentMethodsQuery = useQuery({
    queryKey: [...paymentMethodKeys.all, "quick-order"],
    queryFn: () => searchPaymentMethods({ active: true, page: 0, size: 100 }),
    staleTime: 5 * 60_000,
  });
  const hasHairLine = lines.some((line) => catalogQuery.data?.content.some((item) => item.id === line.catalogItemId && item.itemType === "HAIR_PRODUCT"));
  const hairConfigurationsQuery = useQuery({
    queryKey: hairKeys.list({ active: true, quickOrder: true, effectiveOn: today }),
    queryFn: async () => {
      const params = { active: true, effectiveOn: today, size: 100 };
      const first = await searchHairConfigurations({...params, page: 0});
      const content = [...first.content];
      for (let page=1; page<first.totalPages; page++) content.push(...(await searchHairConfigurations({...params,page})).content);
      return {...first, content};
    },
    enabled: hasHairLine || !!hairEntry,
    staleTime: 5 * 60_000,
  });

  const catalogById = useMemo(
    () => new Map((catalogQuery.data?.content ?? []).map((item) => [item.id, item])),
    [catalogQuery.data],
  );
  const hairLines = useMemo(
    () => lines.filter((line) => line.customerAmount === undefined && catalogById.get(line.catalogItemId)?.itemType === "HAIR_PRODUCT"),
    [catalogById, lines],
  );
  const hairPreviews = useQueries({
    queries: hairLines.map((line) => ({
      queryKey: ["quick-order", "hair-preview", line.hairConfigurationId, line.hairGrams],
      queryFn: () => previewHairCalculation({ configurationId: Number(line.hairConfigurationId), quantity: line.hairGrams }),
      enabled: Number(line.hairConfigurationId) > 0 && positiveWholeNumber(line.hairGrams) > 0,
      staleTime: 20_000,
    })),
  });
  const hairPreviewByLineKey = useMemo(
    () => new Map(hairLines.map((line, index) => [line.key, hairPreviews[index]?.data])),
    [hairLines, hairPreviews],
  );
  const cashMethod = useMemo(
    () => paymentMethodsQuery.data?.content.find((method) => method.code === "CASH"),
    [paymentMethodsQuery.data],
  );

  useEffect(() => {
    if (!paymentMethodId && cashMethod) setPaymentMethodId(String(cashMethod.id));
  }, [cashMethod, paymentMethodId]);

  useEffect(() => {
    const configurations = hairConfigurationsQuery.data?.content ?? [];
    if (configurations.length === 0) return;
    setLines((current) => {
      let changed = false;
      const next = current.map((line) => {
        if (catalogById.get(line.catalogItemId)?.itemType !== "HAIR_PRODUCT" || line.hairConfigurationId) {
          return line;
        }
        const configuration = configurations.find((entry) => entry.hairItemId === line.catalogItemId);
        if (!configuration) return line;
        changed = true;
        return {
          ...line,
          hairConfigurationId: String(configuration.id),
          hairGrams: String(minimumHairGrams(configuration)),
        };
      });
      return changed ? next : current;
    });
  }, [catalogById, hairConfigurationsQuery.data?.content]);

  const lineTotals = useMemo(() => new Map(lines.map((line) => {
    const item = catalogById.get(line.catalogItemId);
    if (!item) return [line.key, 0] as const;
    if (line.customerAmount !== undefined) return [line.key, Number(line.customerAmount)] as const;
    if (item.itemType === "HAIR_PRODUCT") {
      return [line.key, Number(hairPreviewByLineKey.get(line.key)?.finalAmount ?? 0)] as const;
    }
    return [line.key, Number(item.currentSellingPrice) * positiveWholeNumber(line.quantity)] as const;
  })), [catalogById, hairPreviewByLineKey, lines]);
  const total = Array.from(lineTotals.values()).reduce((sum, value) => sum + value, 0);
  const hasUnreadyHairLine = hairLines.some((line, index) => {
    const result = hairPreviews[index];
    return !line.hairConfigurationId || !positiveWholeNumber(line.hairGrams) || result?.isPending || result?.isError || !result?.data;
  });
  const hasInvalidHairQuantity = hairLines.some((line) => {
    const configuration = hairConfigurationsQuery.data?.content.find((entry) => String(entry.id) === line.hairConfigurationId);
    const grams = positiveWholeNumber(line.hairGrams);
    if (!configuration || !grams) return false;
    return (configuration.minimumQuantity !== null && grams < Number(configuration.minimumQuantity))
      || !configuration.stockConfigured
      || (configuration.availableStockGrams !== null && grams > Number(configuration.availableStockGrams));
  });

  const printSavedOrder = async (invoiceId: number) => {
    setPrinting(true);
    setPrintWarning(undefined);
    try {
      await printOrderSlips(await getInvoice(invoiceId), profile?.logoDataUrl);
    } catch {
      setPrintWarning("الأوردر محفوظ، لكن الطباعة لم تكتمل. جرّب إعادة الطباعة.");
    } finally {
      setPrinting(false);
    }
  };

  const mutation = useMutation({
    mutationFn: (input: QuickOrderInput) => createQuickOrder(input),
    onSuccess: async (order) => {
      setSavedOrderNumber(String(order.dailyNo ?? order.invoiceNumber));
      setSavedOrderId(order.invoiceId);
      setSavedQueues(order.departmentQueues ?? []);
      setStockWarnings(order.stockWarnings ?? []);
      setLines([]);
      setDeferred(false);
      setPaidNow("");
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
      setErrors({});
      setServerError(undefined);
      setClientRequestId(requestId());
      // Printing is deliberately not awaited: it cannot fail or retry a saved order.
      void printSavedOrder(order.invoiceId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),
        queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
        queryClient.invalidateQueries({ queryKey: hairKeys.all }),
        invalidateFinancialViews(queryClient),
      ]);
    },
    onError: (error) => setServerError(getArabicApiErrorMessage(error)),
  });

  const changeLine = (key: string, change: Partial<OrderLine>) => {
    setLines((current) => current.map((line) => {
      if (line.key !== key) return line;
      const next = { ...line, ...change };
      if (next.customerAmount !== undefined || catalogById.get(next.catalogItemId)?.itemType !== "HAIR_PRODUCT") return next;
      const selectedConfiguration = hairConfigurationsQuery.data?.content.find(
        (configuration) => String(configuration.id) === next.hairConfigurationId,
      );
      if (!selectedConfiguration) return next;
      const minimumGrams = minimumHairGrams(selectedConfiguration);
      return {
        ...next,
        hairGrams: change.hairConfigurationId !== undefined
          ? String(minimumGrams)
          : String(Math.max(minimumGrams, positiveWholeNumber(next.hairGrams) || minimumGrams)),
      };
    }));
    setServerError(undefined);
  };
  const addItem = (item: CatalogItem) => {
    if (item.itemType === "HAIR_PRODUCT" && item.code?.startsWith("HSL-")) {
      setHairEntry({key: requestId(), catalogItemId:item.id, quantity:"1", hairGrams:"", customerAmount:"",
        hairConfigurationId:""});
      return;
    }
    if (item.itemType === "HAIR_PRODUCT") {
      const existingHairLine = lines.find((line) => catalogById.get(line.catalogItemId)?.itemType === "HAIR_PRODUCT");
      if (existingHairLine) {
        if (existingHairLine.catalogItemId === item.id) {
          changeLine(existingHairLine.key, { hairGrams: String(positiveWholeNumber(existingHairLine.hairGrams) + 1) });
          return;
        }
        setErrors((current) => ({ ...current, lines: "يمكن إضافة نوع شعر واحد فقط في الأوردر الواحد" }));
        return;
      }
    }
    const existing = lines.find((line) => line.catalogItemId === item.id && item.itemType !== "HAIR_PRODUCT");
    if (existing) {
      changeLine(existing.key, { quantity: String(positiveWholeNumber(existing.quantity) + 1) });
      return;
    }
    const configuration = hairConfigurationsQuery.data?.content.find((entry) => entry.hairItemId === item.id);
    setLines((current) => [...current, {
      key: `${item.id}-${Date.now()}-${current.length}`,
      catalogItemId: item.id,
      quantity: "1",
      hairConfigurationId: configuration ? String(configuration.id) : "",
      hairGrams: String(minimumHairGrams(configuration)),
    }]);
    setErrors((current) => ({ ...current, lines: undefined }));
    setServerError(undefined);
  };
  const invalidPhone = !validMobile(customerPhone, deferred);
  const invalidAmount = deferred && (!/^\d+(?:\.\d{1,2})?$/.test(paidNow) || Number(paidNow) >= total);
  const invalidDebt = deferred && (!customerName.trim() || invalidPhone || invalidAmount);
  const submit = () => {
    if (demoMode) { window.dispatchEvent(new Event("demo:write")); return; }
    if (invalidPhone || invalidDebt || mutation.isPending) return;
    const nextErrors: FormErrors = {};
    if (lines.length === 0) nextErrors.lines = "اختر خدمة واحدة على الأقل";
    if (!paymentMethodId) nextErrors.paymentMethod = "اختر طريقة الدفع";
    if (hasUnreadyHairLine) nextErrors.lines = "أكمل بيانات الشعر وانتظر ظهور السعر";
    if (hasInvalidHairQuantity) nextErrors.lines = "تحقق من الحد الأدنى وكمية مخزون الشعر المتاحة";
    if (lines.some((line) => hasFractionalQuantity(line.quantity) || (line.customerAmount === undefined && hasFractionalQuantity(line.hairGrams)))) nextErrors.lines = "الكمية والجرامات لازم تكون أرقام صحيحة";
    if (lines.length > 0 && total <= 0) nextErrors.lines = "تحقق من الكمية والسعر قبل الحفظ";
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setSavedOrderNumber(undefined);
    setServerError(undefined);
    mutation.mutate({
      businessDate: today,
      clientRequestId,
      ...(customerName.trim() ? { customerName: customerName.trim() } : {}),
      ...(deferred ? { debt: {customerName: customerName.trim(), customerPhone: cleanMobile(customerPhone), paidNow} } : {}),
      ...(!deferred && cleanMobile(customerPhone) ? { customerPhone: cleanMobile(customerPhone) } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      lines: lines.map((line) => ({
        catalogItemId: line.catalogItemId,
        quantity: line.quantity,
        ...(line.customerAmount !== undefined ? {customerAmount:line.customerAmount} : {}),
        ...(line.hairConfigurationId ? { hairConfigurationId: Number(line.hairConfigurationId) } : {}),
        ...(catalogById.get(line.catalogItemId)?.itemType === "HAIR_PRODUCT" ? { hairGrams: line.hairGrams } : {}),
      })),
      payments: [{
        paymentMethodId: Number(paymentMethodId),
      }],
    });
  };

  if (catalogQuery.isPending || paymentMethodsQuery.isPending || (hasHairLine && hairConfigurationsQuery.isPending)) return <LoadingState label="جارٍ تجهيز الأوردر..." />;
  const dependencyError = [catalogQuery, paymentMethodsQuery].find((result) => result.isError)?.error;
  if (dependencyError) return <FormServerError message={getArabicApiErrorMessage(dependencyError)} />;
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const catalogItems = (catalogQuery.data?.content ?? []).filter(item => item.categoryNameArabic.trim() !== "شعر" || (item.itemType === "HAIR_PRODUCT" && item.code?.startsWith("HSL-")));
  const categories = Array.from(new Set(catalogItems.map((item) => item.categoryNameArabic)));
  const activeCategory = selectedCategory && categories.includes(selectedCategory) ? selectedCategory : categories[0];
  const visibleItems = catalogItems.filter((item) => item.categoryNameArabic === activeCategory
    && (!normalizedQuery || item.nameArabic.toLocaleLowerCase().includes(normalizedQuery)
      || item.nameEnglish.toLocaleLowerCase().includes(normalizedQuery)));

  const entryConfig = hairConfigurationsQuery.data?.content.find(c => c.hairItemId === hairEntry?.catalogItemId && c.stockType);
  const reserved = lines.filter(l=>l.catalogItemId === hairEntry?.catalogItemId && l.key !== hairEntry?.key)
    .reduce((sum,l)=>sum + Math.round(Number(l.hairGrams)*1000),0);
  const available = Math.max(0, (Math.round(Number(entryConfig?.availableStockGrams ?? 0)*1000) - reserved)/1000);
  const validEntry = !!entryConfig && Number(hairEntry?.hairGrams) > 0 && Number(hairEntry?.hairGrams) <= available && Number(hairEntry?.customerAmount) > 0;
  return <div className="quick-pos" dir="rtl">
    <DialogShell open={!!hairEntry} title={catalogById.get(hairEntry?.catalogItemId ?? -1)?.nameArabic ?? "تركيب الشعر"} onOpenChange={()=>setHairEntry(null)} size="sm">
      {hairEntry && <form className="grid gap-3" onSubmit={event=>{
        event.preventDefault();
        if (!entryConfig || !validEntry) return;
        const entry = {...hairEntry, hairConfigurationId:String(entryConfig.id)};
        setLines(current=>current.some(l=>l.key===entry.key) ? current.map(l=>l.key===entry.key ? entry : l) : [...current,entry]);
        setHairEntry(null); setErrors({}); setServerError(undefined);
      }}>
        <label>الجرامات المستهلكة<Input autoFocus type="text" inputMode="decimal" dir="ltr" required value={hairEntry.hairGrams} onChange={e=>{if (/^\d*(\.\d{0,3})?$/.test(e.target.value)) setHairEntry({...hairEntry,hairGrams:e.target.value});}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault(); document.getElementById("hair-entry-amount")?.focus();}}}/></label>
        <small role="status">{entryConfig ? `المتاح: ${available} جم` : hairConfigurationsQuery.isFetching ? "جارٍ تحميل الرصيد…" : "تعذّر تحميل إعداد الشعر."}</small>
        {entryConfig && Number(hairEntry.hairGrams)>available && <small role="alert" className="text-danger">الجرامات أكبر من المخزون المتاح.</small>}
        <label>حساب العميل (ج.م)<Input id="hair-entry-amount" type="text" inputMode="decimal" dir="ltr" required value={hairEntry.customerAmount} onChange={e=>{if (/^\d*(\.\d{0,2})?$/.test(e.target.value)) setHairEntry({...hairEntry,customerAmount:e.target.value});}}/></label>
        <Button type="submit" disabled={!validEntry}>تأكيد</Button>
      </form>}
    </DialogShell>
    <PageHeader title="أوردر جديد" description="اختار الخدمة، حدّد طريقة الدفع، واحفظ في خطوة واحدة." />
    {savedOrderNumber && <div className="quick-pos-success" role="status"><CheckCircle2 className="h-4 w-4 shrink-0" />تم حفظ الأوردر رقم <span dir="ltr" className="font-mono">{savedOrderNumber}</span>{savedQueues.length > 0 && <span> — الدور: {savedQueues.map((queue) => `${queue.categoryName} ${queue.number}`).join(" ، ")}</span>}{stockWarnings.length > 0 && <small className="text-amber-900">{stockWarnings.join(" · ")}</small>}{savedOrderId && <Button variant="ghost" disabled={printing} onClick={() => void printSavedOrder(savedOrderId)}>إعادة الطباعة</Button>}</div>}
    {printWarning && <p role="status" className="text-sm text-muted">{printWarning}</p>}
    <Card className="quick-pos-customer">
      <FormField label="اسم العميلة" required={deferred} error={deferred && !customerName.trim() ? "اكتب اسم العميلة" : undefined} htmlFor="quick-order-customer-name"><Input id="quick-order-customer-name" value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={150} autoComplete="name" placeholder="اختياري" className="min-h-12" /></FormField>
      <FormField label="رقم الموبايل" htmlFor="quick-order-customer-phone" required={deferred} error={invalidPhone ? mobileMessage : errors.customerPhone}><MobileInput id="quick-order-customer-phone" value={customerPhone} onChange={(event) => { setCustomerPhone(event.target.value); setErrors((current) => ({ ...current, customerPhone: undefined })); }} type="tel" inputMode="tel" maxLength={50} autoComplete="tel" dir="ltr" placeholder="اختياري" className="min-h-12" /></FormField>
    </Card>
    <div className="quick-pos-workspace">
      <div className="quick-pos-catalog">
        <Card className="quick-pos-categories">
          <h2>أقسام الخدمات</h2>
          <nav aria-label="أقسام الخدمات" className="quick-pos-category-grid">
            {categories.map((category) => <button key={category} type="button" aria-pressed={activeCategory === category} onClick={() => setSelectedCategory(category)} className="quick-pos-category" title={category}><span>{category}</span></button>)}
          </nav>
        </Card>
        <Card className="quick-pos-items-panel">
        <h2>اختيار الخدمات</h2>
        <FormField label="ابحث عن خدمة" htmlFor="quick-order-search" error={errors.lines}>
          <div className="relative"><Search className="pointer-events-none absolute end-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" /><Input id="quick-order-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم الخدمة أو المنتج" className="min-h-12 pe-12 text-base" autoFocus /></div>
        </FormField>
        <div className="quick-pos-items-scroll">
          {visibleItems.length === 0 ? <p className="quick-pos-empty">{catalogItems.length === 0 ? "مفيش خدمات لسه، اطلب من الأونر يضيف الخدمات والأسعار." : "مفيش خدمات مطابقة للبحث في القسم ده."}</p> : <div className="quick-pos-item-grid" style={{ "--item-count": visibleItems.length } as CSSProperties}>{visibleItems.map((item) => <button key={item.id} type="button" onClick={() => addItem(item)} className="quick-pos-item" aria-label={`إضافة ${item.nameArabic}`} title={item.nameArabic}><span>{item.nameArabic}</span>{!(item.itemType === "HAIR_PRODUCT" && item.code?.startsWith("HSL-")) && <bdi dir="ltr">{item.itemType === "HAIR_PRODUCT" ? "يُحسب حسب الجرام" : formatMoney(item.currentSellingPrice)}</bdi>}{item.stockBadge && <small className="text-xs text-muted">{item.stockBadge.replace(/جرام$/, "جم")}</small>}</button>)}</div>}
        </div>
        </Card>
      </div>
      <Card className="quick-pos-order">
        <div className="quick-pos-order-heading"><h2>الخدمات المختارة</h2><span>{lines.length} صنف</span></div>
        <div className="quick-pos-order-scroll">
        <div className="quick-pos-lines">{lines.length === 0 ? <p className="quick-pos-empty">الأوردر فاضي — اختار خدمة من القائمة.</p> : <>{lines.map((line) => <OrderLineEditor onEdit={()=>line.customerAmount !== undefined ? setHairEntry(line) : document.getElementById(`quantity-${line.key}`)?.focus()} key={line.key} line={line} item={catalogById.get(line.catalogItemId)} hairConfigurations={hairConfigurationsQuery.data?.content ?? []} hairConfigurationError={hairConfigurationsQuery.isError ? getArabicApiErrorMessage(hairConfigurationsQuery.error) : undefined} hairPreview={hairPreviewByLineKey.get(line.key)} total={lineTotals.get(line.key) ?? 0} onChange={changeLine} onRemove={() => setLines((current) => current.filter((entry) => entry.key !== line.key))} />)}<Button type="button" variant="outline" size="lg" className="min-h-12 w-full" onClick={() => document.getElementById("quick-order-search")?.focus()}><Plus className="h-5 w-5" />خدمة تانية</Button></>}</div>
        <div className="quick-pos-order-options">
        <FormField label="ملاحظات" htmlFor="quick-order-notes"><Input id="quick-order-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} className="min-h-12" /></FormField>
        <section className="quick-pos-payment">
          <div className="flex items-center justify-between"><h2>طريقة الدفع</h2><label><input type="checkbox" checked={deferred} onChange={e => setDeferred(e.target.checked)} /> مديونية</label></div>
          {deferred && <label className="block text-sm">المدفوع الآن (ج.م)<Input inputMode="decimal" value={paidNow} onChange={e => setPaidNow(e.target.value)} aria-invalid={invalidAmount} /><small>{invalidAmount ? "اكتب مبلغًا من صفر لأقل من الإجمالي" : "المتبقي: " + formatMoney(total - Number(paidNow))}</small></label>}
          <FormField label="اختاري طريقة الدفع" htmlFor="quick-order-payment" required error={errors.paymentMethod}>
            <div className="quick-pos-payment-grid" role="group" aria-label="طريقة الدفع">{paymentMethodsQuery.data?.content.map((method) => <Button key={method.id} type="button" size="lg" variant="outline" className={`min-h-12 justify-center whitespace-normal break-words text-base ${String(method.id) === paymentMethodId ? "border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100" : ""}`} aria-pressed={String(method.id) === paymentMethodId} onClick={() => { setPaymentMethodId(String(method.id)); setErrors((current) => ({ ...current, paymentMethod: undefined })); }}>{method.displayNameArabic}</Button>)}</div>
          </FormField>
        </section>
        </div>
        </div>
        <div className="quick-pos-checkout">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-base font-bold text-ink">الإجمالي</span><bdi dir="ltr" className="text-3xl font-black tabular-nums text-emerald-800">{formatMoney(total)}</bdi></div>
          <FormServerError message={serverError} />
          <Button type="button" size="lg" className="min-h-16 w-full bg-emerald-700 text-lg text-white hover:bg-emerald-800 focus-visible:ring-emerald-700" disabled={mutation.isPending || invalidPhone || invalidDebt || Boolean(dependencyError)} onClick={submit}><Save className="h-5 w-5" />{mutation.isPending ? "جارٍ حفظ الأوردر..." : "حفظ الأوردر"}</Button>
        </div>
      </Card>
    </div>
  </div>;
}

function OrderLineEditor({ line, item, hairConfigurations, hairConfigurationError, hairPreview, total, onChange, onRemove, onEdit }: {
  line: OrderLine;
  item: CatalogItem | undefined;
  hairConfigurations: HairConfiguration[];
  hairConfigurationError?: string;
  hairPreview: HairCalculationPreview | undefined;
  total: number;
  onChange: (key: string, change: Partial<OrderLine>) => void;
  onRemove: () => void;
  onEdit: () => void;
}) {
  if (!item) return null;
  const hair = item.itemType === "HAIR_PRODUCT";
  const configurations = hairConfigurations.filter((configuration) => configuration.hairItemId === item.id);
  const selectedConfiguration = configurations.find((configuration) => String(configuration.id) === line.hairConfigurationId);
  const quantity = hair ? line.hairGrams : line.quantity;
  const grams = positiveWholeNumber(line.hairGrams);
  const availableStockGrams = selectedConfiguration?.availableStockGrams;
  const belowMinimum = hair && selectedConfiguration?.minimumQuantity != null
    && grams > 0 && grams < Number(selectedConfiguration.minimumQuantity);
  const stockUnconfigured = hair && selectedConfiguration !== undefined && !selectedConfiguration.stockConfigured;
  const insufficientStock = hair && availableStockGrams != null
    && grams > Number(availableStockGrams);
  const hairQuantityError = hasFractionalQuantity(quantity)
    ? "الجرامات لازم تكون رقم صحيح"
    : belowMinimum
    ? `الحد الأدنى ${selectedConfiguration?.minimumQuantity} جرام`
    : stockUnconfigured
      ? "مخزون هذا الشعر لم يتم تحديده من الأونر بعد"
      : insufficientStock
        ? "الكمية أكبر من المخزون المتاح"
        : undefined;
  const changeQuantity = (value: number) => onChange(line.key, hair ? { hairGrams: String(value) } : { quantity: String(value) });
  const weighed = line.customerAmount !== undefined;
  return <section className="quick-pos-line">
    <header><h3>{item.nameArabic}</h3><bdi>{formatMoney(total)}</bdi><Button variant="ghost" size="icon" title="تعديل" aria-label={`تعديل ${item.nameArabic}`} onClick={onEdit}><Pencil /></Button><Button variant="ghost" size="icon" title="حذف" aria-label={`حذف ${item.nameArabic}`} className="text-danger" onClick={onRemove}><Trash2 /></Button></header>
    <div className="quick-pos-line-fields">{weighed ? <small>{line.hairGrams} جم</small> : <FormField label={hair ? "الجرامات" : "الكمية"} htmlFor={`quantity-${line.key}`} required error={hairQuantityError}><div className="flex items-center gap-2"><Button type="button" variant="outline" size="icon" className="min-h-12 min-w-12 hover:border-emerald-600 hover:bg-emerald-50" aria-label="تقليل الكمية" onClick={() => changeQuantity(Math.max(1, positiveWholeNumber(quantity) - 1))}><Minus className="h-4 w-4" /></Button><Input id={`quantity-${line.key}`} value={quantity} type="number" min="1" step="1" inputMode="numeric" onChange={(event) => onChange(line.key, hair ? { hairGrams: event.target.value } : { quantity: event.target.value })} className="min-h-12 min-w-0 text-center font-black" /><Button type="button" variant="outline" size="icon" className="min-h-12 min-w-12 hover:border-emerald-600 hover:bg-emerald-50" aria-label="زيادة الكمية" onClick={() => changeQuantity(Math.max(1, positiveWholeNumber(quantity)) + 1)}><Plus className="h-4 w-4" /></Button></div></FormField>}{hair && !weighed && <FormField label="نوع الشعر" htmlFor={`hair-configuration-${line.key}`} required error={hairConfigurationError}><Select id={`hair-configuration-${line.key}`} className="min-h-12" value={line.hairConfigurationId} onChange={(event) => onChange(line.key, { hairConfigurationId: event.target.value })}><option value="">اختر نوع الشعر</option>{configurations.map((configuration) => <option key={configuration.id} value={configuration.id}>{[configuration.brand, configuration.length, configuration.color].filter(Boolean).join(" - ")}</option>)}</Select></FormField>}</div>{hair && !weighed && selectedConfiguration && <div className="mt-4 grid gap-2 rounded-xl border border-soft-border bg-white p-3 text-sm sm:grid-cols-2"><p><span className="text-muted">الحد الأدنى: </span><bdi dir="ltr" className="font-black">{selectedConfiguration.minimumQuantity === null ? "غير محدد" : `${formatQuantity(selectedConfiguration.minimumQuantity)} جرام`}</bdi></p><p><span className="text-muted">المتاح: </span><bdi dir="ltr" className="font-black">{selectedConfiguration.stockConfigured ? `${formatQuantity(selectedConfiguration.availableStockGrams)} جرام` : "لم يتم تحديده"}</bdi></p><p><span className="text-muted">سعر الجرام: </span><bdi dir="ltr" className="font-black">{formatMoney(selectedConfiguration.unitSellingPrice)}</bdi></p><p><span className="text-muted">رسوم التركيب: </span><bdi dir="ltr" className="font-black">{formatMoney(selectedConfiguration.installationFee)}</bdi></p>{hairPreview && <><p><span className="text-muted">سعر الشعر: </span><bdi dir="ltr" className="font-black">{formatMoney(hairPreview.baseProductAmount)}</bdi></p><p><span className="text-muted">إجمالي الشعر: </span><bdi dir="ltr" className="font-black text-emerald-800">{formatMoney(hairPreview.finalAmount)}</bdi></p></>}</div>}</section>;
}
