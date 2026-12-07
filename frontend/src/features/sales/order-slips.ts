import type { InvoiceDetails } from "@/features/sales/types";
import { formatQuantity } from "@/lib/format";
import { escapePrintHtml as escapeHtml, printMoney as money, receiptTime, thermalHeader, thermalPrintStyles, printThermalHtml } from "@/lib/thermal-print";

export function buildOrderSlipsHtml(invoice: InvoiceDetails, logoDataUrl?: string | null): string {
  const queues = invoice.departmentQueues ?? [];
  const date = escapeHtml(invoice.businessDate.replaceAll("-", "/"));
  const time = escapeHtml(receiptTime(invoice.completedAt ?? invoice.createdAt));
  const code = escapeHtml(String(invoice.dailyNo ?? invoice.invoiceNumber));
  const rows = invoice.items.map((item) => `<tr><td dir="rtl">${escapeHtml(item.itemNameArabic)}</td><td>${escapeHtml(formatQuantity(item.quantity))}</td><td>${money(item.unitOriginalSellingPrice)}</td><td>${money(item.finalLineTotal)}</td></tr>`).join("");
  const queueBlock = queues.length ? `<section class="queue">${queues.map((queue) => `<p>الدور رقم ${queue.number} — قسم ${escapeHtml(queue.categoryName)}</p>`).join("")}</section>` : "";
  const serviceSlips = (queues.length ? queues : [null]).map((queue) => {
    const items = queue ? invoice.items.filter((item) => queue.itemIds.includes(item.id)) : invoice.items;
    return `<section class="department">${queue ? `<header class="queue"><p>الدور رقم ${queue.number} — قسم ${escapeHtml(queue.categoryName)}</p></header>` : ""}<p class="code">${invoice.dailyNo == null ? "كود" : "كود الفاتورة"} <bdi>${code}</bdi></p><div class="date-time"><bdi>${date}</bdi><bdi>${time}</bdi></div><table dir="rtl"><thead><tr><th>اسم الصنف</th><th>الكمية</th></tr></thead><tbody>${items.map((item) => `<tr><td>${escapeHtml(item.itemNameArabic)}</td><td><bdi>${escapeHtml(formatQuantity(item.quantity))}</bdi></td></tr>`).join("")}</tbody></table></section>`;
  }).join("");
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>أوردر ${code}</title><style>${thermalPrintStyles}</style></head><body><section class="slip customer">${thermalHeader(logoDataUrl)}
    <div class="metadata"><span>${invoice.dailyNo == null ? "invoice code" : "كود الفاتورة"}</span><b>${code}</b><span>invoice date</span><b>${date}</b><span>invoice time</span><bdi>${time}</bdi><span>user</span><b>${escapeHtml(invoice.completedBy ?? invoice.createdBy ?? "")}</b><span>name</span><b dir="auto">${escapeHtml(invoice.customerName?.trim() || "00CASH")}</b></div>
    <table class="receipt-table" dir="ltr"><colgroup><col><col><col><col></colgroup><thead><tr><th>Product</th><th>Quantity</th><th>Price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>${queueBlock}
    <section class="summary"><div><strong>TOTAL</strong><bdi>${money(invoice.subtotal)}</bdi></div><div><strong>DISCOUNT</strong><bdi>${money(invoice.discountTotal)}</bdi></div><div><strong>TOTAL</strong><bdi>${money(invoice.finalTotal)}</bdi></div>${invoice.debt ? `<div><strong>المدفوع</strong><bdi>${money(invoice.debt.initialPaid)}</bdi></div><div><strong>المتبقي</strong><bdi>${money(Number(invoice.finalTotal)-Number(invoice.debt.initialPaid))}</bdi></div>` : ""}</section>
    <footer><p>${escapeHtml(import.meta.env.VITE_RECEIPT_ADDRESS || "١ شارع العرض التجريبي")}</p><p><bdi>${escapeHtml(import.meta.env.VITE_RECEIPT_PHONE || "01000000001")}</bdi></p></footer></section><section class="slip service">${serviceSlips}</section></body></html>`;
}

/** Uses the existing browser-print mechanism, isolated from screen/A4 styles. */
export function printOrderSlips(invoice: InvoiceDetails, logoDataUrl?: string | null): Promise<void> {
  return printThermalHtml(buildOrderSlipsHtml(invoice, logoDataUrl), "طباعة إيصال الأوردر وتذاكر الأقسام");
}
