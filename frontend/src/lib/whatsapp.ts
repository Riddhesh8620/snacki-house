/** WhatsApp number that receives orders. Update here if it changes. */
export const ORDER_WHATSAPP_NUMBER = "917506437508"; // country code + number, no +
export const SHOP_NAME = "Snacki House";

export interface CartItem {
  id: string;
  name: string;
  price: number;
  weight?: string | null;
}

export type CartLine = { item: CartItem; qty: number };

export function buildOrderMessage(lines: CartLine[]): string {
  const items = lines.filter((l) => l.qty > 0);
  const total = items.reduce((s, l) => s + l.item.price * l.qty, 0);

  const header = `🛒 *New Order — ${SHOP_NAME}*`;
  const body = items
    .map(
      (l, i) =>
        `${i + 1}. ${l.item.name} (${l.item.weight}) × ${l.qty} = ₹${l.item.price * l.qty}`,
    )
    .join("\n");
  const footer = `\n———————————\n*Total: ₹${total}*\n\nPlease confirm availability and share payment details. 🙏`;

  return `${header}\n\n${body}${footer}`;
}

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${ORDER_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}