import Link from "next/link";
import { BackIcon, NextIcon } from "@/components/icons";
import { getShop, requireAdmin } from "@/lib/auth";
import { formatPrice, PAYMENT_METHODS, paymentLabel } from "@/lib/format";
import { addDays, formatTime, isYmd, longDate, ymdInTz } from "@/lib/time";
import { loadAppointments, loadSales } from "../data";

// dinheiro do dia: nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

type Entry = {
  key: string;
  at: string;
  who: string;
  what: string;
  barber: string;
  method: string | null;
  cents: number;
  href: string;
};

export default async function CaixaPage({ searchParams }: PageProps<"/admin/faturamento/caixa">) {
  const params = await searchParams;
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const tz = shop.timezone;
  const today = ymdInTz(new Date(), tz);
  const ymd = isYmd(params.data) ? params.data : today;
  const next = addDays(ymd, 1);

  const [appts, sales] = await Promise.all([
    loadAppointments(supabase, tz, ymd, next),
    loadSales(supabase, tz, ymd, next),
  ]);
  const done = appts.filter((a) => a.status === "completed");
  const pending = appts.filter((a) => a.status === "scheduled");

  const entries: Entry[] = [
    ...done.map((a) => ({
      key: a.id,
      at: a.starts_at,
      who: a.client_name,
      what: (a.services_label ?? a.services?.name) ?? "Serviço",
      barber: a.barbers?.name ?? "",
      method: a.payment_method,
      cents: a.price_cents,
      href: `/admin?data=${ymd}&sel=${a.id}`,
    })),
    ...sales.map((o) => ({
      key: o.id,
      at: o.picked_up_at!,
      who: o.customer_name,
      what: o.order_items.map((it) => `${it.qty}× ${it.product_name}`).join(", "),
      barber: "",
      method: o.payment_method,
      cents: o.total_cents,
      href: "/admin/pedidos?aba=retirados",
    })),
  ].sort((x, y) => x.at.localeCompare(y.at));

  const total = entries.reduce((s, e) => s + e.cents, 0);
  const services = done.reduce((s, a) => s + a.price_cents, 0);
  const products = sales.reduce((s, o) => s + o.total_cents, 0);
  const byMethod = [...PAYMENT_METHODS.map(([k, label]) => [k, label] as const), [null, "Não informado"] as const].map(
    ([k, label]) => {
      const list = entries.filter((e) => e.method === k);
      return { key: k ?? "nenhum", label, count: list.length, cents: list.reduce((s, e) => s + e.cents, 0) };
    },
  );
  const missing = byMethod.find((m) => m.key === "nenhum")!;

  const byBarber = Object.values(
    done.reduce<Record<string, { name: string; cents: number; count: number }>>((acc, a) => {
      acc[a.barber_id] ??= { name: a.barbers?.name ?? "—", cents: 0, count: 0 };
      acc[a.barber_id].cents += a.price_cents;
      acc[a.barber_id].count += 1;
      return acc;
    }, {}),
  ).sort((x, y) => y.cents - x.cents);

  const q = (d: string) => `/admin/faturamento/caixa?data=${d}`;

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <Link href="/admin/faturamento" className="eyebrow text-brass">
            ← FATURAMENTO
          </Link>
          <h1 className="font-display m-0 text-5xl leading-none">CAIXA DO DIA</h1>
          <span className="text-sm text-muted">{longDate(ymd)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={q(addDays(ymd, -1))}
            aria-label="Dia anterior"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
          >
            <BackIcon size={20} />
          </Link>
          <Link
            href="/admin/faturamento/caixa"
            className="flex h-11 items-center rounded-xl border border-line bg-card px-4 text-sm font-semibold"
          >
            Hoje
          </Link>
          <Link
            href={q(next)}
            aria-label="Próximo dia"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
          >
            <NextIcon size={20} />
          </Link>
          <form action="/admin/faturamento/caixa" className="flex">
            <input type="date" name="data" defaultValue={ymd} aria-label="Ir para data" className="field h-11 w-40 py-0" />
            <button className="sr-only">Ir</button>
          </form>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)] lg:gap-4">
        <div className="flex flex-col justify-between gap-3 rounded-[18px] bg-brand px-5 py-[18px] text-ink">
          <div className="flex flex-col gap-1">
            <span className="eyebrow">ENTROU NO CAIXA</span>
            <span className="font-display text-[48px] leading-none">{formatPrice(total)}</span>
          </div>
          <span className="text-xs font-semibold">
            Serviços {formatPrice(services)} · Produtos {formatPrice(products)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {byMethod
            .filter((m) => m.key !== "nenhum")
            .map((m) => (
              <div key={m.key} className="flex flex-col gap-1 rounded-[18px] border border-line bg-card px-4 py-4">
                <span className="text-xs font-semibold text-muted">{m.label}</span>
                <span className="font-display text-[32px] leading-none">{formatPrice(m.cents)}</span>
                <span className="text-xs text-muted">
                  {m.count} {m.count === 1 ? "lançamento" : "lançamentos"}
                </span>
              </div>
            ))}
        </div>
      </div>

      {missing.count > 0 && (
        <p className="m-0 rounded-xl bg-bad-tint px-4 py-3 text-sm text-bad">
          {missing.count === 1 ? "1 lançamento está" : `${missing.count} lançamentos estão`} sem forma de pagamento (
          {formatPrice(missing.cents)}). Toque nele na lista abaixo para informar.
        </p>
      )}
      {pending.length > 0 && (
        <p className="-mt-2 m-0 text-[13px] text-muted">
          Ainda {pending.length === 1 ? "há 1 horário" : `há ${pending.length} horários`} deste dia sem marcar como
          atendido ou falta.{" "}
          <Link href={`/admin?data=${ymd}`} className="font-semibold text-brand">
            Abrir agenda
          </Link>
        </p>
      )}

      <div className="flex flex-wrap items-start gap-5">
        <section className="card flex min-w-0 flex-[999_1_480px] flex-col gap-2 rounded-[20px] p-5">
          <b className="text-[15px]">Lançamentos</b>
          {entries.length === 0 && <p className="m-0 text-sm text-muted">Nada entrou no caixa neste dia.</p>}
          <ul className="m-0 flex list-none flex-col p-0">
            {entries.map((e) => (
              <li key={e.key} className="border-b border-line last:border-0">
                <Link href={e.href} className="flex items-center gap-3 py-3">
                  <span className="w-11 shrink-0 text-sm font-bold tabular-nums text-muted">
                    {formatTime(new Date(e.at), tz)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="truncate text-sm">{e.who}</b>
                    <span className="truncate text-xs text-muted">
                      {e.what}
                      {e.barber ? ` · ${e.barber}` : ""}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5">
                    <b className="text-sm">{formatPrice(e.cents)}</b>
                    <span className={`text-xs font-semibold ${e.method ? "text-muted" : "text-bad"}`}>
                      {paymentLabel(e.method)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="card flex min-w-0 flex-[1_1_280px] flex-col gap-3 rounded-[20px] p-5">
          <b className="text-[15px]">Por barbeiro</b>
          {byBarber.length === 0 && <p className="m-0 text-sm text-muted">Nenhum atendimento concluído.</p>}
          {byBarber.map((b) => (
            <div key={b.name} className="flex items-baseline justify-between gap-3 border-b border-line pb-2.5 last:border-0">
              <span className="flex flex-col">
                <span className="text-sm">{b.name}</span>
                <span className="text-xs text-muted">
                  {b.count} {b.count === 1 ? "atendimento" : "atendimentos"}
                </span>
              </span>
              <b>{formatPrice(b.cents)}</b>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
