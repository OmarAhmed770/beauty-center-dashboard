const PAPER_WIDTH_MM = 80;

export const escapePrintHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
export const printMoney = (value: string | number) => Number(value).toFixed(2);

export function receiptTime(value: string) {
  // LocalDateTime is already business-local; do not reinterpret it as UTC.
  const [hour = "0", minute = "00", second = "00"] = value.split("T")[1]?.split(":") ?? [];
  return `${String(Number(hour) % 12 || 12).padStart(2, "0")}:${minute}:${second.slice(0, 2)} ${Number(hour) >= 12 ? "م" : "ص"}`;
}

export function thermalHeader(logoDataUrl?: string | null, subtitle?: string) {
  const logo = logoDataUrl && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(logoDataUrl)
    ? `<img class="logo" src="${escapePrintHtml(logoDataUrl)}" alt="شعار المركز">` : "";
  return `<header>${logo}<h1>${escapePrintHtml(import.meta.env.VITE_BUSINESS_NAME || "Beauty Center Demo")}</h1>${subtitle ? `<h2>${escapePrintHtml(subtitle)}</h2>` : ""}</header>`;
}

export const thermalPrintStyles = `
  @page { margin:0; }
  *{box-sizing:border-box} html,body{margin:0;padding:0;color:#000;background:#fff;font-family:Tahoma,"Courier New",monospace;font-size:12px;line-height:1.3}
  .slip{width:${PAPER_WIDTH_MM}mm;padding:3mm 4mm 0;display:flow-root;overflow-wrap:anywhere}.code bdi{white-space:normal;overflow-wrap:anywhere}
  header{text-align:center;margin:1mm 0 2mm}.logo{display:block;max-width:32mm;max-height:15mm;margin:0 auto;object-fit:contain;filter:grayscale(1) contrast(2)}
  h1{font:18px Georgia,serif;letter-spacing:1px;margin:1mm 0 2mm}h2{font-size:16px;margin:1mm 0}
  .metadata{display:grid;grid-template-columns:1fr 1fr;gap:1mm 2mm;direction:ltr;margin-bottom:3mm}.metadata b{font-weight:normal;overflow-wrap:anywhere}
  table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{padding:1mm .5mm;border:1px dashed #000;text-align:center}
  th{font-size:10px;white-space:nowrap}td:first-child{overflow-wrap:anywhere}td:not(:first-child){white-space:nowrap;direction:ltr;font-variant-numeric:tabular-nums}
  thead{display:table-header-group}tr{break-inside:avoid}bdi{direction:ltr;white-space:nowrap}
  .receipt-table{font-size:10.5px}.receipt-table td:first-child{font-size:11.5px}.receipt-table col:first-child{width:34%}.receipt-table col:nth-child(2){width:20%}.receipt-table col:nth-child(n+3){width:23%}
  .queue{text-align:center;font-weight:bold;font-size:18px;border-block:2px solid #000;margin:2mm 0;padding:1mm 0;break-inside:avoid}.queue p{margin:.5mm 0}
  .summary{border:1px solid #000;padding:1.5mm;margin:2mm 0;direction:ltr;break-inside:avoid}.summary div{display:grid;grid-template-columns:1fr 1fr;text-align:center;align-items:center}.summary strong{border:1px solid #000;padding:1mm;font-size:13px}.summary bdi{font-size:13px}
  footer{text-align:center;line-height:1.35;font-size:10.5px;border-bottom:1px dashed #000;padding-bottom:1mm;break-inside:avoid}footer p{margin:1mm 0}
  .department{break-inside:avoid-page;page-break-inside:avoid;border-bottom:1px dashed #000;padding-bottom:2mm;margin-bottom:2mm}.department .queue{border:0}
  .code{text-align:center;overflow-wrap:anywhere;font-size:14px;font-weight:bold;margin:1mm 0}.date-time{display:flex;justify-content:space-between;gap:2mm;margin:1mm 0 2mm}.service th:first-child{width:75%}
  .closing-table th{text-align:right;white-space:normal;font-size:12px;width:65%;font-weight:normal}.closing-table td{white-space:normal;overflow-wrap:anywhere}.closing-table .section th{font-weight:bold;text-align:center;border-top:2px solid #000}.closing-table .total{font-weight:bold}
`;

/** One top-level slip per job. A failed receipt must not discard the service ticket. */
export async function printThermalHtml(html: string, title: string): Promise<void> {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const slips = Array.from(doc.body.querySelectorAll(":scope > .slip"));
  if (!slips.length) throw new Error("No thermal slip");
  let failed = false;
  for (const slip of slips) {
    doc.body.replaceChildren(slip);
    try { await printJob("<!doctype html>" + doc.documentElement.outerHTML, title); }
    catch { failed = true; }
  }
  if (failed) throw new Error("Thermal printing incomplete");
}

function printJob(html: string, title: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.title = title;
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAPER_WIDTH_MM}mm;height:1px;border:0`;
    const cleanup = () => frame.remove();
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; cleanup(); reject(new Error("Print frame timed out")); }, 10_000);
    frame.onload = async () => {
      try {
        const printWindow = frame.contentWindow;
        if (!printWindow) throw new Error("Print window unavailable");
        await printWindow.document.fonts?.ready;
        await Promise.all(Array.from(printWindow.document.images).map((image) => image.decode()));
        if (timedOut) return;
        window.clearTimeout(timeout);
        const doc = printWindow.document;
        const slip = doc.querySelector<HTMLElement>(".slip")!;
        for (const cell of slip.querySelectorAll<HTMLElement>("td:not(:first-child), .receipt-table th")) {
          let size = parseFloat(printWindow.getComputedStyle(cell).fontSize);
          while (cell.scrollWidth > cell.clientWidth && size > 5) cell.style.fontSize = (size -= .5) + "px";
        }
        const heightMm = Math.ceil(slip.getBoundingClientRect().height * 25.4 / 96 + 4);
        const style = doc.createElement("style");
        style.textContent = `@page { size: ${PAPER_WIDTH_MM}mm ${heightMm}mm; margin: 0; }`;
        doc.head.appendChild(style);
        printWindow.addEventListener("afterprint", () => window.setTimeout(() => { cleanup(); resolve(); }, 0), { once: true });
        printWindow.focus();
        printWindow.print();
      } catch (error) {
        window.clearTimeout(timeout);
        cleanup();
        reject(error);
      }
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
