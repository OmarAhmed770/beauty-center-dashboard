import { describe, expect, it } from "vitest";
import { buildOrderSlipsHtml } from "@/features/sales/order-slips";
import type { InvoiceDetails } from "@/features/sales/types";

const invoice = {
  id: 7, invoiceNumber: "INV-7", businessDate: "2026-11-27", completedAt: "2026-11-27T20:11:07",
  completedBy: "owner", customerName: "", subtotal: 450, discountTotal: 50, finalTotal: 400,
  items: [
    { id: 1, itemNameArabic: "باديكير", quantity: 1, unitOriginalSellingPrice: 200, finalLineTotal: 150 },
    { id: 2, itemNameArabic: "صبغة <script>bad</script>", quantity: 1, unitOriginalSellingPrice: 250, finalLineTotal: 250 },
  ],
  departmentQueues: [
    { categoryId: 1, categoryName: "الباديكير", queueDate: "2026-11-27", number: 3, itemIds: [1] },
    { categoryId: 2, categoryName: "الصبغة", queueDate: "2026-11-27", number: 1, itemIds: [2] },
  ],
} as InvoiceDetails;

describe("إيصالات الأوردر الحرارية", () => {
  it("يطبع العميل ثم تذكرة لكل قسم بلا أسعار ومن البيانات المحفوظة فقط", () => {
    const html = buildOrderSlipsHtml(invoice, "data:image/png;base64,AAAA");
    const document = new DOMParser().parseFromString(html, "text/html");
    const slips = document.querySelectorAll(".slip");
    expect(slips).toHaveLength(2);
    expect(slips[0].classList.contains("customer")).toBe(true);
    expect(slips[0].textContent).toContain("Beauty Center Demo");
    expect(slips[0].textContent).toContain("00CASH");
    expect(slips[0].textContent).toContain("2026/11/27");
    expect(slips[0].textContent).toContain("08:11:07 م");
    expect(slips[0].querySelector(".summary")?.textContent).toBe("TOTAL450.00DISCOUNT50.00TOTAL400.00");
    expect(slips[0].textContent).toContain("الدور رقم 3 — قسم الباديكير");
    expect(slips[0].textContent).toContain("الدور رقم 1 — قسم الصبغة");
    expect(slips[0].textContent).toContain("01000000001");
    expect(slips[0].querySelector(".logo")?.getAttribute("src")).toBe("data:image/png;base64,AAAA");
    const departments = slips[1].querySelectorAll(".department");
    expect(departments).toHaveLength(2);
    expect(departments[0].textContent).toContain("الدور رقم 3 — قسم الباديكير");
    expect(departments[0].textContent).toContain("اسم الصنف");
    expect(departments[0].textContent).toContain("باديكير");
    expect(departments[0].textContent).not.toContain("صبغة");
    expect(departments[0].querySelector("tbody")?.textContent).not.toContain("200");
    expect(departments[1].textContent).toContain("صبغة <script>bad</script>");
    expect(departments[1].textContent).not.toContain("250");
    expect(document.querySelectorAll("script")).toHaveLength(0);
    expect(html).toContain("width:80mm");
    expect(html.match(/@page/g)).toHaveLength(1);
    expect(html).not.toContain("break-after:page");
    expect(html).not.toContain("page:department");
    expect(slips[0].querySelector("footer")).not.toBeNull();
  });

  it("يطبع أوردرًا بقسم واحد، ويكرر نفس الأرقام دون احتسابها أو تغيير الفاتورة", () => {
    const single = { ...invoice, items: [invoice.items[0]], departmentQueues: [invoice.departmentQueues![0]], customerName: "عميلة" };
    const before = JSON.stringify(single);
    const html = buildOrderSlipsHtml(single);
    expect(new DOMParser().parseFromString(html, "text/html").querySelectorAll(".slip")).toHaveLength(2);
    expect(buildOrderSlipsHtml(single)).toBe(html);
    expect(JSON.stringify(single)).toBe(before);
    expect(html).toContain("عميلة");
    expect(html).not.toContain("00CASH");
  });

  it("لا يخترع أرقامًا للفواتير القديمة ولا يحمل شعارًا من مصدر خارجي", () => {
    const html = buildOrderSlipsHtml({ ...invoice, departmentQueues: null }, "https://external.invalid/logo.png");
    const document = new DOMParser().parseFromString(html, "text/html");
    expect(document.querySelectorAll(".slip")).toHaveLength(2);
    expect(document.querySelector(".queue")).toBeNull();
    expect(document.querySelector("img")).toBeNull();
  });

  it("يحافظ على رقم 10000.00 وQuantity دون لف وعلى التفاف أسماء الأصناف", () => {
    const html = buildOrderSlipsHtml({ ...invoice, items: [{ ...invoice.items[0],
      itemNameArabic: "جلسة العناية بالبشرة وتنظيف وترطيب الوجه بالكامل", unitOriginalSellingPrice: 10000, finalLineTotal: 10000 }] });
    const document = new DOMParser().parseFromString(html, "text/html");
    expect(document.querySelector(".receipt-table tbody td:nth-child(3)")?.textContent).toBe("10000.00");
    expect(document.querySelector(".receipt-table th:nth-child(2)")?.textContent).toBe("Quantity");
    expect(html).toContain("td:not(:first-child){white-space:nowrap");
    expect(html).toContain("td:first-child{overflow-wrap:anywhere}");
    expect(html).not.toMatch(/min-height|(?<!max-)height:[0-9]+mm/);
  });
});
