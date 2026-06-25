import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

export interface ReceiptInput {
  orderNo: number;
  customerName: string;
  customerPhone: string;
  address?: string | null;
  items: Array<{ name: string; qty: number; unit_price_paise: number }>;
  subtotal_paise: number;
  speed_post_paise: number;
  total_paise: number;
  upi_vpa: string;
  shop_name: string;
  shop_phone: string;
}

const rupees = (p: number) => `Rs. ${(p / 100).toFixed(2)}`;

export async function renderReceiptPdf(input: ReceiptInput): Promise<Uint8Array> {
  const upiUrl = `upi://pay?pa=${encodeURIComponent(input.upi_vpa)}&pn=${encodeURIComponent(input.shop_name)}&am=${(input.total_paise / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent("Order #" + input.orderNo)}`;
  const qrPng = await QRCode.toBuffer(upiUrl, { type: "png", width: 360, margin: 1 });

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const qrImg = await pdf.embedPng(qrPng);

  const maroon = rgb(0.45, 0.1, 0.15);
  const ink = rgb(0.15, 0.15, 0.15);
  const muted = rgb(0.45, 0.45, 0.45);

  let y = 800;
  page.drawRectangle({ x: 0, y: 760, width: 595, height: 60, color: maroon });
  page.drawText(input.shop_name, { x: 40, y: 790, size: 22, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Order Receipt", { x: 40, y: 770, size: 11, font, color: rgb(1, 1, 1) });
  page.drawText(`#${String(input.orderNo).padStart(5, "0")}`, {
    x: 470, y: 785, size: 18, font: bold, color: rgb(1, 1, 1),
  });

  y = 730;
  page.drawText("Bill To", { x: 40, y, size: 10, font: bold, color: muted });
  y -= 16;
  page.drawText(input.customerName, { x: 40, y, size: 13, font: bold, color: ink });
  y -= 14;
  page.drawText(input.customerPhone, { x: 40, y, size: 11, font, color: ink });
  if (input.address) {
    y -= 14;
    const lines = wrap(input.address, 60);
    for (const ln of lines) {
      page.drawText(ln, { x: 40, y, size: 10, font, color: ink });
      y -= 12;
    }
  }

  y -= 20;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.5, color: muted });
  y -= 18;
  page.drawText("Item", { x: 40, y, size: 10, font: bold, color: muted });
  page.drawText("Qty", { x: 360, y, size: 10, font: bold, color: muted });
  page.drawText("Price", { x: 410, y, size: 10, font: bold, color: muted });
  page.drawText("Amount", { x: 490, y, size: 10, font: bold, color: muted });
  y -= 8;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.5, color: muted });

  for (const it of input.items) {
    y -= 18;
    page.drawText(it.name, { x: 40, y, size: 11, font, color: ink });
    page.drawText(String(it.qty), { x: 365, y, size: 11, font, color: ink });
    page.drawText(rupees(it.unit_price_paise), { x: 410, y, size: 11, font, color: ink });
    page.drawText(rupees(it.unit_price_paise * it.qty), { x: 490, y, size: 11, font, color: ink });
  }

  y -= 18;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.5, color: muted });
  y -= 18;
  page.drawText("Subtotal", { x: 410, y, size: 11, font, color: ink });
  page.drawText(rupees(input.subtotal_paise), { x: 490, y, size: 11, font, color: ink });
  y -= 16;
  page.drawText("Speed Post", { x: 410, y, size: 11, font, color: ink });
  page.drawText(rupees(input.speed_post_paise), { x: 490, y, size: 11, font, color: ink });
  y -= 18;
  page.drawLine({ start: { x: 400, y }, end: { x: 555, y }, thickness: 0.5, color: muted });
  y -= 18;
  page.drawText("Total", { x: 410, y, size: 13, font: bold, color: maroon });
  page.drawText(rupees(input.total_paise), { x: 490, y, size: 13, font: bold, color: maroon });

  // UPI block
  y -= 60;
  page.drawRectangle({ x: 40, y: y - 140, width: 515, height: 170, color: rgb(0.98, 0.95, 0.9) });
  page.drawText("Pay with any UPI app", { x: 60, y: y + 10, size: 13, font: bold, color: maroon });
  page.drawText(`UPI ID: ${input.upi_vpa}`, { x: 60, y: y - 10, size: 11, font, color: ink });
  page.drawText(`Amount: ${rupees(input.total_paise)}`, { x: 60, y: y - 28, size: 11, font, color: ink });
  page.drawText(`Reference: Order #${input.orderNo}`, { x: 60, y: y - 46, size: 11, font, color: ink });
  page.drawText("Scan the QR or copy the UPI ID. Share screenshot of the payment on WhatsApp.", {
    x: 60, y: y - 80, size: 9, font, color: muted,
  });
  page.drawImage(qrImg, { x: 420, y: y - 130, width: 120, height: 120 });

  page.drawText(`Questions? WhatsApp ${input.shop_phone}`, {
    x: 40, y: 40, size: 9, font, color: muted,
  });

  return await pdf.save();
}

function wrap(text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > width) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}