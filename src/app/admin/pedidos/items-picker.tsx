"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/format";

export type PickerProduct = {
  id: string;
  name: string;
  price_cents: number;
  track_stock: boolean;
  stock_qty: number;
  in_stock: boolean;
};

/** Lista de produtos com botoes - / + para montar o pedido (envia qty_<id>) */
export function ItemsPicker({ products }: { products: PickerProduct[] }) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [q, setQ] = useState("");
  const max = (p: PickerProduct) => (p.track_stock ? p.stock_qty : p.in_stock ? 999 : 0);
  const set = (p: PickerProduct, n: number) => setQty((s) => ({ ...s, [p.id]: Math.max(0, Math.min(max(p), n)) }));
  const total = products.reduce((s, p) => s + (qty[p.id] ?? 0) * p.price_cents, 0);
  const count = Object.values(qty).reduce((s, n) => s + n, 0);
  const term = q.trim().toLowerCase();
  const shown = term ? products.filter((p) => p.name.toLowerCase().includes(term) || qty[p.id]) : products;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-[13px] font-semibold text-muted">Produtos</legend>
      {products.length > 6 && (
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar produto"
          aria-label="Buscar produto"
          className="field"
        />
      )}
      <div className="flex max-h-72 flex-col overflow-y-auto rounded-xl border border-line">
        {!shown.length && <p className="px-3 py-3 text-sm text-muted">Nenhum produto encontrado.</p>}
        {shown.map((p) => {
          const n = qty[p.id] ?? 0;
          const out = p.track_stock ? p.stock_qty === 0 : !p.in_stock;
          return (
            <div
              key={p.id}
              className={`flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-0 ${n ? "bg-brand-tint" : ""}`}
            >
              {n > 0 && <input type="hidden" name={`qty_${p.id}`} value={n} />}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`truncate text-sm font-semibold ${out ? "text-muted" : ""}`}>{p.name}</span>
                <span className="text-xs text-muted">
                  {formatPrice(p.price_cents)}
                  {" · "}
                  {p.track_stock ? (
                    p.stock_qty === 0 ? (
                      <span className="text-bad">esgotado</span>
                    ) : (
                      `${p.stock_qty} em estoque`
                    )
                  ) : (
                    "sem controle"
                  )}
                </span>
              </span>
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => set(p, n - 1)}
                  disabled={n === 0}
                  aria-label={`Tirar um ${p.name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-lg disabled:opacity-30"
                >
                  −
                </button>
                <b className="w-6 text-center text-[15px]" aria-live="polite">
                  {n}
                </b>
                <button
                  type="button"
                  onClick={() => set(p, n + 1)}
                  disabled={n >= max(p)}
                  aria-label={`Adicionar um ${p.name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-lg font-bold text-ink disabled:bg-line disabled:text-muted"
                >
                  +
                </button>
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between rounded-xl bg-card px-3.5 py-2.5">
        <span className="text-sm text-muted">{count === 1 ? "1 item" : `${count} itens`}</span>
        <b className="text-lg text-brand">{formatPrice(total)}</b>
      </div>
    </fieldset>
  );
}
