import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SimpleOrderPage } from "@/features/sales/simple-order-page";

const mocks = vi.hoisted(() => ({
  authUser: { value: null as { employeeId: number | null } | null },
  createQuickOrder: vi.fn(),
  getInvoice: vi.fn(),
  printOrderSlips: vi.fn(),
  searchCatalogItems: vi.fn(),
  searchEmployees: vi.fn(),
  searchHairConfigurations: vi.fn(),
  previewHairCalculation: vi.fn(),
  searchPaymentMethods: vi.fn(),
}));

vi.mock("@/features/sales/api", () => ({ createQuickOrder: mocks.createQuickOrder, getInvoice: mocks.getInvoice, invoiceKeys: { all: ["invoices"] } }));
vi.mock("@/features/sales/order-slips", () => ({ printOrderSlips: mocks.printOrderSlips }));
vi.mock("@/features/business/currency-context", () => ({ useBusinessProfile: () => ({ profile: { logoDataUrl: null } }) }));
vi.mock("@/features/catalog/api", () => ({ catalogKeys: { all: ["catalog"], items: (params: object) => ["catalog", params] }, searchCatalogItems: mocks.searchCatalogItems }));
vi.mock("@/features/employees/api", () => ({ employeeKeys: { all: ["employees"] }, searchEmployees: mocks.searchEmployees }));
vi.mock("@/features/hair/api", () => ({ hairKeys: { all: ["hair"], list: (params: object) => ["hair", params] }, searchHairConfigurations: mocks.searchHairConfigurations, previewHairCalculation: mocks.previewHairCalculation }));
vi.mock("@/features/payment-methods/api", () => ({ paymentMethodKeys: { all: ["payment-methods"] }, searchPaymentMethods: mocks.searchPaymentMethods }));
vi.mock("@/features/auth/auth-context", () => ({ useAuth: () => ({ user: mocks.authUser.value }) }));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><SimpleOrderPage /></MemoryRouter></QueryClientProvider>);
}

describe("شاشة أوردر الكتالوج", () => {
  beforeEach(() => {
    mocks.createQuickOrder.mockReset();
    mocks.getInvoice.mockReset().mockResolvedValue({ id: 7, invoiceNumber: "INV-POS" });
    mocks.printOrderSlips.mockReset().mockResolvedValue(undefined);
    mocks.authUser.value = null;
    mocks.searchCatalogItems.mockResolvedValue({ content: [{ id: 10, nameArabic: "قص شعر", nameEnglish: "Cut", itemType: "SERVICE", categoryNameArabic: "تصفيف", currentSellingPrice: 250, active: true }] });
    mocks.searchEmployees.mockResolvedValue({ content: [{ id: 9, name: "منى", active: true }] });
    mocks.searchHairConfigurations.mockResolvedValue({ content: [] });
    mocks.searchPaymentMethods.mockResolvedValue({ content: [
      { id: 1, code: "CASH", displayNameArabic: "نقدي", requiresReferenceNumber: false },
      { id: 2, code: "FAWRY", displayNameArabic: "فوري", requiresReferenceNumber: true },
    ] });
  });

  it("لا يحفظ قبل اختيار خدمة", async () => {
    renderPage();
    await screen.findByRole("button", { name: "إضافة قص شعر" });
    await userEvent.click(screen.getByRole("button", { name: "حفظ الأوردر" }));
    expect(await screen.findByText("اختر خدمة واحدة على الأقل")).toHaveAttribute("role", "alert");
    expect(mocks.createQuickOrder).not.toHaveBeenCalled();
  });

  it("يعرض تنبيه المخزون بدون تعطيل البيع", async () => {
    mocks.searchCatalogItems.mockResolvedValue({ content: [{ id: 10, nameArabic: "جل", nameEnglish: "Gel", categoryNameArabic: "أظافر", itemType: "PRODUCT", currentSellingPrice: 15, stockBadge: "منخفض" }] });
    mocks.createQuickOrder.mockResolvedValue({ invoiceId: 8, invoiceNumber: "INV-8", stockWarnings: ["نفد مخزون جل"] });
    const user = userEvent.setup();
    renderPage();
    const card = await screen.findByRole("button", { name: "إضافة جل" });
    expect(card).toHaveTextContent("منخفض");
    await user.click(card);
    await user.click(screen.getByRole("button", { name: "حفظ الأوردر" }));
    expect(await screen.findByText("نفد مخزون جل")).toBeVisible();
    expect(screen.getByText("INV-8")).toBeVisible();
  });

  it("يعرض كل صفحات الكتالوج ويصفّي الأقسام والبحث محليًا", async () => {
    mocks.searchCatalogItems.mockClear();
    mocks.searchCatalogItems.mockImplementation(async ({ page }) => ({
      totalPages: 2,
      content: page === 0
        ? [{ id: 10, nameArabic: "قص شعر", nameEnglish: "Cut", itemType: "SERVICE", categoryNameArabic: "تصفيف", currentSellingPrice: 250, active: true }]
        : [{ id: 11, nameArabic: "تنظيف", nameEnglish: "Clean", itemType: "SERVICE", categoryNameArabic: "بشرة", currentSellingPrice: 300, active: true }],
    }));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "بشرة" }));
    expect(screen.getByRole("button", { name: "إضافة تنظيف" })).toHaveTextContent("300");
    expect(screen.queryByRole("button", { name: "إضافة قص شعر" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "تصفيف" }));
    await user.type(screen.getByLabelText(/ابحث عن خدمة/), "قص");
    expect(screen.getByRole("button", { name: "إضافة قص شعر" })).toHaveTextContent("250");
    expect(screen.queryByRole("button", { name: "إضافة تنظيف" })).not.toBeInTheDocument();
    expect(mocks.searchCatalogItems).toHaveBeenCalledTimes(2);
    expect(mocks.searchCatalogItems).toHaveBeenLastCalledWith({ active: true, page: 1, size: 100 });
  });

  it("يحافظ على أزرار الكمية والحذف والإجمالي وإفراغ الأوردر بعد الحفظ", async () => {
    mocks.createQuickOrder.mockResolvedValue({ invoiceNumber: "INV-POS", lines: [] });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "إضافة قص شعر" }));
    await user.click(screen.getByRole("button", { name: "زيادة الكمية" }));
    expect(screen.getByRole("spinbutton", { name: /الكمية/ })).toHaveValue(2);
    await user.click(screen.getByRole("button", { name: "تقليل الكمية" }));
    expect(screen.getByRole("spinbutton", { name: /الكمية/ })).toHaveValue(1);
    await user.click(screen.getByRole("button", { name: "حذف قص شعر" }));
    expect(screen.getByText(/الأوردر فاضي/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "إضافة قص شعر" }));
    await user.click(screen.getByRole("button", { name: "حفظ الأوردر" }));
    expect(await screen.findByText(/تم حفظ الأوردر رقم/)).toHaveTextContent("INV-POS");
    expect(screen.getByText(/الأوردر فاضي/)).toBeVisible();
  });

  it("لا يجعل تعذر إعدادات الشعر الاختيارية شاشة الأوردر العادي غير قابلة للاستخدام", async () => {
    mocks.searchHairConfigurations.mockRejectedValue(new Error("An unexpected error occurred."));
    renderPage();
    expect(await screen.findByRole("button", { name: "إضافة قص شعر" })).toBeEnabled();
    expect(screen.queryByText("حصلت مشكلة، جرّب تاني")).not.toBeInTheDocument();
  });

  it("يعرض أرقام الدور المحفوظة ويطبع بعد النجاح فقط دون إفشال الحفظ عند خطأ الطباعة", async () => {
    mocks.createQuickOrder.mockResolvedValue({ invoiceId: 7, invoiceNumber: "INV-QUEUE", lines: [], departmentQueues: [
      { categoryId: 1, categoryName: "باديكير", number: 3, itemIds: [1], queueDate: "2026-11-27" },
      { categoryId: 2, categoryName: "صبغة", number: 1, itemIds: [2], queueDate: "2026-11-27" },
    ] });
    mocks.printOrderSlips.mockRejectedValueOnce(new Error("Printer unavailable"));
    const user = userEvent.setup();
    renderPage();
    expect(mocks.printOrderSlips).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "إضافة قص شعر" }));
    await user.click(screen.getByRole("button", { name: "حفظ الأوردر" }));
    expect(await screen.findByText(/الدور: باديكير 3 ، صبغة 1/)).toBeVisible();
    expect(await screen.findByText(/الأوردر محفوظ، لكن الطباعة لم تكتمل/)).toBeVisible();
    expect(screen.getByText(/الأوردر فاضي/)).toBeVisible();
    expect(mocks.createQuickOrder).toHaveBeenCalledTimes(1);
    expect(mocks.getInvoice).toHaveBeenCalledWith(7);
    await user.click(screen.getByRole("button", { name: "إعادة الطباعة" }));
    await waitFor(() => expect(mocks.printOrderSlips).toHaveBeenCalledTimes(2));
    expect(mocks.createQuickOrder).toHaveBeenCalledTimes(1);
  });

  it("يبقي أسماء الأقسام كاملة ويعرض خدمات القسم المحدد فقط", async () => {
    const categories = ["السويت والواكس", "تنظيف البشرة", "البروتينات", "الاستشوار"];
    mocks.searchCatalogItems.mockResolvedValue({ content: categories.map((categoryNameArabic, index) => ({
      id: index + 1, nameArabic: `خدمة ${index}`, nameEnglish: `Service ${index}`, itemType: "SERVICE", categoryNameArabic, currentSellingPrice: 100, active: true,
    })) });
    renderPage();
    for (const category of categories) expect(await screen.findByRole("button", { name: category })).toHaveTextContent(category);
    expect(screen.getByRole("button", { name: categories[0] })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("button", { name: /^إضافة خدمة/ })).toHaveLength(1);
  });

  it("يحفظ خدمة من الكتالوج بلا سعر مرسل من العميل", async () => {
    mocks.createQuickOrder.mockResolvedValue({ invoiceId: 7, invoiceNumber: "INV-20260801-ABC", total: 250, lines: [] });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "إضافة قص شعر" }));
    await user.type(screen.getByLabelText("اسم العميلة"), "سارة أحمد");
    await user.type(screen.getByLabelText("رقم الموبايل"), "01001234567");
    await user.type(screen.getByLabelText("ملاحظات"), "طلب سريع");
    expect(screen.queryByLabelText(/الموظف/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "حفظ الأوردر" }));

    await waitFor(() => expect(mocks.createQuickOrder).toHaveBeenCalledWith(expect.objectContaining({
      lines: [expect.objectContaining({ catalogItemId: 10, quantity: "1" })],
      payments: [{ paymentMethodId: 1 }],
      clientRequestId: expect.any(String),
      customerName: "سارة أحمد",
      customerPhone: "01001234567",
      notes: "طلب سريع",
    })));
    expect(mocks.createQuickOrder.mock.calls[0][0].lines[0]).not.toHaveProperty("employeeId");
    expect(mocks.createQuickOrder.mock.calls[0][0].lines[0]).not.toHaveProperty("price");
    expect(await screen.findByText(/تم حفظ الأوردر رقم/)).toHaveTextContent("INV-20260801-ABC");
  });

  it("يحفظ أوردر فوري بدون مرجع دفع", async () => {
    mocks.createQuickOrder.mockResolvedValue({ invoiceId: 8, invoiceNumber: "INV-REF", total: 250, lines: [] });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "إضافة قص شعر" }));
    await user.click(screen.getByRole("button", { name: "فوري" }));
    await user.click(screen.getByRole("button", { name: "حفظ الأوردر" }));
    expect(screen.queryByLabelText(/رقم العملية/)).not.toBeInTheDocument();
    await waitFor(() => expect(mocks.createQuickOrder).toHaveBeenCalled());
    expect(mocks.createQuickOrder.mock.calls[0][0].payments[0]).not.toHaveProperty("referenceNumber");
  });

  it("يعطل الحفظ أثناء الإرسال ويبقي البيانات عند خطأ يمكن إصلاحه", async () => {
    let rejectRequest: (error: Error) => void = () => undefined;
    mocks.createQuickOrder.mockImplementationOnce(() => new Promise((_, reject) => { rejectRequest = reject; }));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "إضافة قص شعر" }));
    await user.click(screen.getByRole("button", { name: "حفظ الأوردر" }));
    expect(await screen.findByRole("button", { name: "جارٍ حفظ الأوردر..." })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "جارٍ حفظ الأوردر..." }));
    expect(mocks.createQuickOrder).toHaveBeenCalledTimes(1);
    rejectRequest(new Error("تعذر حفظ الأوردر الآن"));
    expect(await screen.findByText("تعذر حفظ الأوردر الآن")).toHaveAttribute("role", "alert");
    expect(screen.getAllByText("قص شعر")).toHaveLength(2);
  });

  it("يسجل نفس إعداد الشعر كبندين بوزن وحساب مستقلين", async () => {
    const user = userEvent.setup();
    mocks.searchCatalogItems.mockResolvedValue({ content: [{ id:20, code:"HSL-TEST", nameArabic:"أفيز أحمر 70", nameEnglish:"hair", itemType:"HAIR_PRODUCT", categoryNameArabic:"شعر", stockBadge:"المخزون: 1000 جرام" }] });
    mocks.searchHairConfigurations.mockResolvedValue({ content: [{id:30, hairItemId:20, stockType:"أفيز أحمر", availableStockGrams:1000}] });
    mocks.createQuickOrder.mockResolvedValue({invoiceId:7,invoiceNumber:"TEST"});
    renderPage();
    for (const [grams,amount] of [["120","600"],["2.5","30"]]) {
      await user.click(await screen.findByRole("button",{name:"إضافة أفيز أحمر 70"}));
      await user.type(screen.getByLabelText("الجرامات المستهلكة"),grams);
      await user.type(screen.getByLabelText("حساب العميل (ج.م)"),amount);
      await user.click(screen.getByRole("button",{name:"تأكيد"}));
    }
    await user.click(screen.getByRole("button",{name:"حفظ الأوردر"}));
    await waitFor(()=>expect(mocks.createQuickOrder).toHaveBeenCalled());
    expect(mocks.createQuickOrder.mock.calls[0][0].lines).toEqual([
      {catalogItemId:20, quantity:"1", hairConfigurationId:30, hairGrams:"120", customerAmount:"600"},
      {catalogItemId:20, quantity:"1", hairConfigurationId:30, hairGrams:"2.5", customerAmount:"30"},
    ]);
  });

  it("يضبط جرامات الشعر تلقائيًا على الحد الأدنى ويمنع النزول عنه عند تغيير النوع", async () => {
    mocks.searchCatalogItems.mockResolvedValue({ content: [{ id: 20, nameArabic: "شعر طبيعي", nameEnglish: "Hair", itemType: "HAIR_PRODUCT", categoryNameArabic: "تركيب شعر", currentSellingPrice: 0, active: true }] });
    mocks.searchHairConfigurations.mockResolvedValue({ content: [{
      id: 30,
      hairItemId: 20,
      hairItemNameArabic: "شعر طبيعي",
      hairItemNameEnglish: "Hair",
      hairItemCode: "HAIR-1",
      brand: "Brand",
      length: "50 سم",
      color: null,
      unitType: "جرام",
      unitSellingPrice: 20,
      unitCost: null,
      installationFee: 15,
      minimumQuantity: 2,
      stockConfigured: true,
      availableStockGrams: 5,
      active: true,
      effectiveDate: "2026-11-14",
      version: 0,
      createdAt: "2026-11-14T00:00:00",
      updatedAt: "2026-11-14T00:00:00",
      createdBy: "owner",
      updatedBy: "owner",
    }, {
      id: 31,
      hairItemId: 20,
      hairItemNameArabic: "شعر طبيعي",
      hairItemNameEnglish: "Hair",
      hairItemCode: "HAIR-1",
      brand: "Brand",
      length: "60 سم",
      color: null,
      unitType: "جرام",
      unitSellingPrice: 22,
      unitCost: null,
      installationFee: 15,
      minimumQuantity: 4,
      stockConfigured: true,
      availableStockGrams: 5,
      active: true,
      effectiveDate: "2026-11-14",
      version: 0,
      createdAt: "2026-11-14T00:00:00",
      updatedAt: "2026-11-14T00:00:00",
      createdBy: "owner",
      updatedBy: "owner",
    }] });
    mocks.previewHairCalculation.mockResolvedValue({ baseProductAmount: 20, installationFee: 15, subtotal: 35, discountAmount: 0, calculatedFinalAmount: 35, overridden: false, finalAmount: 35, costEstimate: null });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "إضافة شعر طبيعي" }));
    await user.selectOptions(await screen.findByLabelText(/نوع الشعر/), "30");
    const gramsInput = screen.getByLabelText(/الجرامات/);
    expect(gramsInput).toHaveValue(2);
    expect((await screen.findByText(/الحد الأدنى:/)).parentElement).toHaveTextContent("2 جرام");
    expect(screen.getByText(/المتاح:/).parentElement).toHaveTextContent("5 جرام");
    expect(screen.getByText(/سعر الجرام:/).parentElement).toHaveTextContent("20");
    fireEvent.change(gramsInput, { target: { value: "1" } });
    expect(gramsInput).toHaveValue(2);
    await user.selectOptions(screen.getByLabelText(/نوع الشعر/), "31");
    expect(gramsInput).toHaveValue(4);
  });
});
