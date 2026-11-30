import { LOW_STOCK } from "@/lib/stock";

export function StockBadge({ tracked, qty }: { tracked: boolean; qty: number }) {
  const [cls, text] = !tracked
    ? ["bg-line text-muted", "Sem controle de estoque"]
    : qty === 0
      ? ["bg-bad-tint text-bad", "Esgotado"]
      : qty <= LOW_STOCK
        ? ["bg-brand-tint text-brand", "Estoque baixo"]
        : ["bg-ok-tint text-ok", "Em estoque"];
  return <span className={`self-start rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{text}</span>;
}
