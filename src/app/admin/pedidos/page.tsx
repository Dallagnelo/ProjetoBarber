import Link from "next/link";
import { SectionTabs } from "../section-tabs";
import { Modal } from "@/components/modal";
import { ChatIcon, PlusIcon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Alert } from "@/components/ui";
import { getShop, requireAdmin } from "@/lib/auth";
import { formatPhone, formatPrice, PAYMENT_METHODS, paymentLabel, whatsappLink } from "@/lib/format";
import { shortDateTime } from "@/lib/stock";
import { createOrder, setOrderStatus } from "../actions";
import { ItemsPicker } from "./items-picker";

const TABS = [
  ["aguardando", "Aguardando retirada", "reservado"],
  ["retirados", "Retirados", "retirado"],
  ["cancelados", "Cancelados", "cancelado"],
] as const;

// dado critico (horarios, estoque, pedidos): nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

export default async function PedidosPage({ searchParams }: PageProps<"/admin/pedidos">) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const tabKey = TABS.find(([k]) => k === one("aba"))?.[0] ?? "aguardando";
  const status = TABS.find(([k]) => k === tabKey)![2];
  const isNew = one("novo") === "1";

  const [{ data: orders }, { data: waiting }, { data: products }, { data: clients }] = await Promise.all([
    supabase
      .from("orders")
      .select("*, order_items(id, product_name, qty, unit_price_cents)")
      .eq("status", status)
      .order("created_at", { ascending: status === "reservado" })
      .limit(100),
    supabase.from("orders").select("total_cents").eq("status", "reservado"),
    isNew
      ? supabase
          .from("products")
          .select("id, name, price_cents, track_stock, stock_qty, in_stock")
          .order("name")
      : Promise.resolve({ data: [] as never[] }),
    isNew
      ? supabase.from("profiles").select("full_name").eq("role", "client").order("full_name").limit(1000)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const waitingCount = waiting?.length ?? 0;
  const err = one("erro");
  const ok = one("ok");
  const ret = tabKey === "aguardando" ? "/admin/pedidos" : `/admin/pedidos?aba=${tabKey}`;

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <SectionTabs group="produtos" current="/admin/pedidos" />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display m-0 text-5xl leading-none">PEDIDOS</h1>
        <Link href={`${ret}${ret.includes("?") ? "&" : "?"}novo=1`} scroll={false} className="btn-primary-sm">
          <PlusIcon size={18} />
          Novo pedido
        </Link>
      </header>

      <div role="tablist" className="flex gap-1 self-start overflow-x-auto rounded-xl bg-card p-1">
        {TABS.map(([key, label]) => (
          <Link
            key={key}
            role="tab"
            aria-selected={tabKey === key}
            href={key === "aguardando" ? "/admin/pedidos" : `/admin/pedidos?aba=${key}`}
            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] px-3.5 text-[13px] ${
              tabKey === key ? "bg-brand font-bold text-ink" : "font-semibold text-muted"
            }`}
          >
            {label}
            {key === "aguardando" && waitingCount > 0 && (
              <span
                className={`rounded-full px-1.5 text-[11px] font-bold ${
                  tabKey === key ? "bg-ink text-brand" : "bg-brand text-ink"
                }`}
              >
                {waitingCount}
              </span>
            )}
          </Link>
        ))}
      </div>

      {err && !isNew && <Alert kind="error">{err}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}

      {!orders?.length ? (
        <section className="card flex flex-col items-start gap-3 rounded-[20px] p-6">
          <b className="text-lg">
            {status === "reservado"
              ? "Nenhum pedido aguardando retirada"
              : status === "retirado"
                ? "Nenhum pedido retirado ainda"
                : "Nenhum pedido cancelado"}
          </b>
          {status === "reservado" && (
            <p className="text-sm text-muted">
              Quando um cliente pedir um produto (no balcão ou pelo WhatsApp), registre aqui. Os produtos saem do
              estoque na hora e ficam separados até ele retirar. Se cancelar, voltam para o estoque.
            </p>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {orders.map((o) => {
            const wa = o.customer_phone
              ? whatsappLink(
                  o.customer_phone,
                  `Olá, ${o.customer_name.split(" ")[0]}! Seu pedido #${o.number} (${formatPrice(o.total_cents)}) está separado aqui na ${shop.name}. É só passar para retirar.`,
                )
              : null;
            return (
              <article key={o.id} className="card flex flex-col gap-3 rounded-[20px] p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-xs font-semibold text-muted">
                      Pedido #{o.number} · {shortDateTime(o.created_at, shop.timezone)}
                    </span>
                    <b className="truncate text-[17px]">{o.customer_name}</b>
                    {o.customer_phone && <span className="text-xs text-muted">{formatPhone(o.customer_phone)}</span>}
                  </span>
                  <b className="shrink-0 text-lg text-brand">{formatPrice(o.total_cents)}</b>
                </div>
                <ul className="m-0 flex list-none flex-col gap-1 rounded-xl bg-ink-2 p-3 text-sm">
                  {o.order_items.map((it) => (
                    <li key={it.id} className="flex justify-between gap-3">
                      <span className="min-w-0 truncate">
                        <b>{it.qty}×</b> {it.product_name}
                      </span>
                      <span className="shrink-0 text-muted">{formatPrice(it.qty * it.unit_price_cents)}</span>
                    </li>
                  ))}
                </ul>
                {o.note && <p className="m-0 text-xs text-muted">Obs.: {o.note}</p>}
                {o.status === "retirado" && o.picked_up_at && (
                  <p className="m-0 text-xs text-ok">
                    Retirado em {shortDateTime(o.picked_up_at, shop.timezone)} · {paymentLabel(o.payment_method)}
                  </p>
                )}
                {o.status === "cancelado" && o.cancelled_at && (
                  <p className="m-0 text-xs text-bad">
                    Cancelado em {shortDateTime(o.cancelled_at, shop.timezone)}. Produtos devolvidos ao estoque.
                  </p>
                )}
                {o.status !== "cancelado" && (
                  <div className="flex flex-wrap gap-2">
                    {o.status === "reservado" && (
                      <StatusForm id={o.id} status="retirado" ret={ret} className="btn-primary-sm flex-1" withPayment>
                        Cliente retirou
                      </StatusForm>
                    )}
                    {o.status === "reservado" && wa && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-ghost" aria-label="Avisar pelo WhatsApp">
                        <ChatIcon size={18} />
                        Avisar
                      </a>
                    )}
                    <StatusForm
                      id={o.id}
                      status="cancelado"
                      ret={ret}
                      className="btn-ghost text-bad"
                      confirm={`Cancelar o pedido #${o.number}? Os produtos voltam para o estoque.`}
                    >
                      {o.status === "retirado" ? "Cliente devolveu" : "Cancelar"}
                    </StatusForm>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {isNew && (
        <Modal title="NOVO PEDIDO" eyebrow="PEDIDOS" closeHref={ret} error={err}>
          <form action={createOrder} className="flex flex-col gap-3">
            <Field label="Cliente">
              <input
                name="customer_name"
                required
                maxLength={120}
                list="clientes"
                autoComplete="off"
                placeholder="Nome do cliente"
                className="field"
              />
              <datalist id="clientes">
                {(clients ?? []).map((c, i) => (
                  <option key={i} value={c.full_name} />
                ))}
              </datalist>
            </Field>
            <Field label="WhatsApp (opcional)">
              <input
                name="customer_phone"
                type="tel"
                inputMode="tel"
                maxLength={30}
                placeholder="(11) 99999-9999"
                className="field"
              />
            </Field>
            <ItemsPicker products={products ?? []} />
            <Field label="Observação (opcional)">
              <input name="note" maxLength={300} placeholder="Retira sábado, separar a de 100g..." className="field" />
            </Field>
            <Field label="Forma de pagamento (se já pagou)">
              <PaymentSelect />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="picked_up" className="h-4 w-4 accent-[#FFC700]" />
              Cliente já levou agora (venda no balcão)
            </label>
            <p className="-mt-1 text-xs text-muted">
              Os produtos saem do estoque assim que o pedido é registrado. Se cancelar depois, eles voltam.
            </p>
            <SubmitButton className="btn-primary-sm mt-1" pendingText="Registrando...">
              Registrar pedido
            </SubmitButton>
          </form>
        </Modal>
      )}
    </main>
  );
}

function StatusForm({
  id,
  status,
  ret,
  className,
  confirm,
  withPayment = false,
  children,
}: {
  id: string;
  status: "retirado" | "cancelado";
  ret: string;
  className: string;
  confirm?: string;
  withPayment?: boolean;
  children: React.ReactNode;
}) {
  return (
    <form action={setOrderStatus} className={`${className.includes("flex-1") ? "flex flex-1" : "flex"} gap-2`}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="return" value={ret} />
      {withPayment && <PaymentSelect required className="field h-11 w-28 shrink-0 py-0 text-[13px]" />}
      <SubmitButton className={`${className} w-full`} pendingText="Salvando..." confirm={confirm}>
        {children}
      </SubmitButton>
    </form>
  );
}

function PaymentSelect({ required = false, className = "field" }: { required?: boolean; className?: string }) {
  return (
    <select name="payment_method" required={required} defaultValue="" aria-label="Forma de pagamento" className={className}>
      <option value="" disabled={required}>
        {required ? "Pagou em…" : "Ainda não pagou"}
      </option>
      {PAYMENT_METHODS.map(([key, name]) => (
        <option key={key} value={key}>
          {name}
        </option>
      ))}
    </select>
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
