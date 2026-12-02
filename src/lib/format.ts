export function formatPrice(cents: number) {
  const hasCents = cents % 100 !== 0;
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? "";
}

/** "45,00" ou "45" -> 4500 */
export function parsePriceToCents(value: string) {
  const n = Number(value.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

/** Mantem so digitos; devolve null se vazio */
export function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 13);
  return digits || null;
}

/** "47999990000" -> "(47) 99999-0000" */
export function formatPhone(value: string | null | undefined) {
  if (!value) return "";
  let d = value.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return value;
}

/** Link do WhatsApp com mensagem pronta (assume Brasil quando sem DDI) */
export function whatsappLink(phone: string | null | undefined, text: string) {
  if (!phone) return null;
  let d = phone.replace(/\D/g, "");
  if (d.length < 10) return null;
  if (!(d.length >= 12 && d.startsWith("55"))) d = `55${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

/** Formas de pagamento aceitas no balcão (mesma ordem do banco) */
export const PAYMENT_METHODS = [
  ["pix", "Pix"],
  ["dinheiro", "Dinheiro"],
  ["debito", "Débito"],
  ["credito", "Crédito"],
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number][0];
export const paymentLabel = (m: string | null | undefined) =>
  PAYMENT_METHODS.find(([k]) => k === m)?.[1] ?? "Não informado";
export const isPaymentMethod = (m: string): m is PaymentMethod => PAYMENT_METHODS.some(([k]) => k === m);
