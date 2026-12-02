import Link from "next/link";
import { SectionTabs } from "../section-tabs";
import { Modal } from "@/components/modal";
import { ImageIcon, PlusIcon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Alert } from "@/components/ui";
import { getShop, requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { productImageUrl } from "@/lib/products";
import { LOW_STOCK, shortDateTime } from "@/lib/stock";
import { moveStock } from "../actions";
import { StockBadge } from "./stock-badge";

const KIND_LABEL: Record<string, string> = {
  entrada: "Entrada",
  pedido: "Pedido",
  cancelamento: "Pedido cancelado",
  ajuste: "Ajuste de contagem",
  perda: "Perda / uso",
};

const MOVE_TYPES = [
  ["entrada", "Entrada", "Chegou mercadoria"],
  ["ajuste", "Ajuste", "Contei e o número é outro"],
  ["perda", "Saída", "Quebrou, venceu ou usou na barbearia"],
] as const;

// dado critico (horarios, estoque, pedidos): nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

export default async function EstoquePage({ searchParams }: PageProps<"/admin/estoque">) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const tab = one("aba") === "historico" ? "historico" : "produtos";

  const [{ data: products }, { data: moves }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, image_path, price_cents, stock_qty, track_stock, in_stock, active")
      .order("name"),
    tab === "historico"
      ? supabase
          .from("stock_movements")
          .select("id, product_id, kind, qty, balance, note, created_at, orders(number)")
          .order("created_at", { ascending: false })
          .limit(150)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const list = products ?? [];
  const tracked = list.filter((p) => p.track_stock);
  const out = tracked.filter((p) => p.stock_qty === 0).length;
  const low = tracked.filter((p) => p.stock_qty > 0 && p.stock_qty <= LOW_STOCK).length;
  const units = tracked.reduce((s, p) => s + p.stock_qty, 0);
  const value = tracked.reduce((s, p) => s + p.stock_qty * p.price_cents, 0);
  const nameOf = (id: string) => list.find((p) => p.id === id)?.name ?? "Produto excluído";

  const moverId = one("mover");
  const moving = list.find((p) => p.id === moverId) ?? null;
  const modalOpen = !!moverId;
  const kindParam = one("tipo");
  const kind = MOVE_TYPES.some(([k]) => k === kindParam) ? kindParam! : "entrada";
  const err = one("erro");
  const ok = one("ok");
  const closeHref = tab === "historico" ? "/admin/estoque?aba=historico" : "/admin/estoque";

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <SectionTabs group="produtos" current="/admin/estoque" />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display m-0 text-5xl leading-none">ESTOQUE</h1>
        <Link href="/admin/estoque?mover=1&tipo=entrada" scroll={false} className="btn-primary-sm">
          <PlusIcon size={18} />
          Entrada de produtos
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Unidades em estoque" value={String(units)} />
        <Stat label="Valor em estoque" value={formatPrice(value)} />
        <Stat label="Estoque baixo" value={String(low)} tone={low ? "warn" : undefined} />
        <Stat label="Esgotados" value={String(out)} tone={out ? "bad" : undefined} />
      </div>

      <div role="tablist" className="flex gap-1 self-start rounded-xl bg-card p-1">
        {(
          [
            ["produtos", "Produtos", "/admin/estoque"],
            ["historico", "Histórico", "/admin/estoque?aba=historico"],
          ] as const
        ).map(([key, label, href]) => (
          <Link
            key={key}
            role="tab"
            aria-selected={tab === key}
            href={href}
            className={`flex h-9 items-center rounded-[9px] px-3.5 text-[13px] ${
              tab === key ? "bg-brand font-bold text-ink" : "font-semibold text-muted"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {err && !modalOpen && <Alert kind="error">{err}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}

      {tab === "produtos" ? (
        !list.length ? (
          <section className="card flex flex-col items-start gap-3 rounded-[20px] p-6">
            <b className="text-lg">Nenhum produto cadastrado</b>
            <p className="text-sm text-muted">Cadastre os produtos primeiro e depois dê entrada no estoque.</p>
            <Link href="/admin/produtos?novo=1" className="btn-primary-sm">
              <PlusIcon size={18} />
              Cadastrar produto
            </Link>
          </section>
        ) : (
          <div className="card flex flex-col overflow-hidden rounded-[20px] p-0">
            {list.map((p) => {
              const img = productImageUrl(p.image_path);
              return (
                <div key={p.id} className="flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-0">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ink-2 text-line-2">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <ImageIcon size={20} />
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <b className="truncate text-[15px]">{p.name}</b>
                    <StockBadge tracked={p.track_stock} qty={p.stock_qty} />
                  </span>
                  <span className="flex flex-col items-end">
                    <b className={`text-2xl leading-none ${p.track_stock ? "" : "text-muted"}`}>
                      {p.track_stock ? p.stock_qty : "–"}
                    </b>
                    <span className="text-[11px] text-muted">un.</span>
                  </span>
                  <span className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                    <Link
                      href={`/admin/estoque?mover=${p.id}&tipo=entrada`}
                      scroll={false}
                      className="flex h-9 items-center justify-center rounded-xl bg-brand px-3 text-[13px] font-bold text-ink hover:bg-brand-hover"
                    >
                      + Entrada
                    </Link>
                    <Link
                      href={`/admin/estoque?mover=${p.id}&tipo=ajuste`}
                      scroll={false}
                      className="flex h-9 items-center justify-center rounded-xl border border-line px-3 text-[13px] font-semibold text-muted hover:border-line-2"
                    >
                      Ajustar
                    </Link>
                  </span>
                </div>
              );
            })}
          </div>
        )
      ) : !moves?.length ? (
        <section className="card flex flex-col gap-2 rounded-[20px] p-6">
          <b className="text-lg">Nenhuma movimentação ainda</b>
          <p className="text-sm text-muted">Entradas, pedidos e ajustes aparecem aqui, do mais novo para o mais antigo.</p>
        </section>
      ) : (
        <div className="card flex flex-col overflow-hidden rounded-[20px] p-0">
          {moves.map((m) => (
            <div key={m.id} className="flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-0">
              <span
                className={`flex h-10 w-14 shrink-0 items-center justify-center rounded-xl text-[15px] font-bold ${
                  m.qty > 0 ? "bg-ok-tint text-ok" : m.qty < 0 ? "bg-bad-tint text-bad" : "bg-line text-muted"
                }`}
              >
                {m.qty > 0 ? `+${m.qty}` : m.qty}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="truncate text-[14px]">{nameOf(m.product_id)}</b>
                <span className="truncate text-xs text-muted">
                  {KIND_LABEL[m.kind] ?? m.kind}
                  {m.orders?.number ? ` #${m.orders.number}` : ""}
                  {m.note ? ` · ${m.note}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                <span className="text-xs text-muted">{shortDateTime(m.created_at, shop.timezone)}</span>
                <span className="text-xs">
                  Saldo <b>{m.balance}</b>
                </span>
              </span>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <Modal title="MOVIMENTAR ESTOQUE" eyebrow="ESTOQUE" closeHref={closeHref} error={err}>
          <form action={moveStock} className="flex flex-col gap-3">
            <input type="hidden" name="return" value={closeHref} />
            <Field label="Produto">
              <select name="product_id" defaultValue={moving?.id ?? ""} required className="field">
                <option value="" disabled>
                  Escolha o produto
                </option>
                {list.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.track_stock ? ` (${p.stock_qty} em estoque)` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-[13px] font-semibold text-muted">O que aconteceu?</legend>
              <div className="grid grid-cols-3 gap-2">
                {MOVE_TYPES.map(([k, label, hint]) => (
                  <label
                    key={k}
                    className="flex cursor-pointer flex-col gap-0.5 rounded-xl border border-line p-2.5 has-[:checked]:border-brand has-[:checked]:bg-brand-tint"
                  >
                    <input type="radio" name="kind" value={k} defaultChecked={kind === k} className="sr-only" />
                    <b className="text-[14px]">{label}</b>
                    <span className="text-[11px] leading-snug text-muted">{hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Quantidade (na entrada e saída) ou total contado (no ajuste)">
              <input
                name="qty"
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                required
                autoFocus
                placeholder="0"
                className="field"
              />
            </Field>
            <Field label="Observação (opcional)">
              <input name="note" maxLength={200} placeholder="Nota fiscal 123, fornecedor..." className="field" />
            </Field>
            {moving && !moving.track_stock && (
              <p className="-mt-1 text-xs text-muted">
                A partir de agora o sistema passa a controlar este produto: com 0 unidades ele aparece como esgotado na
                vitrine.
              </p>
            )}
            <SubmitButton className="btn-primary-sm mt-1" pendingText="Salvando...">
              Salvar
            </SubmitButton>
          </form>
        </Modal>
      )}
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warn" | "bad" }) {
  return (
    <div className="card flex flex-col gap-1 rounded-[18px] p-4">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <b className={`text-2xl ${tone === "bad" ? "text-bad" : tone === "warn" ? "text-brand" : ""}`}>{value}</b>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}
