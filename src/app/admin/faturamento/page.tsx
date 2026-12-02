import Link from "next/link";
import { getShop, requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { ymdInTz } from "@/lib/time";
import { buckets, loadAppointments, loadSales, periodRange, previousRange, ymdOf, type Period } from "./data";

export default async function FaturamentoPage({ searchParams }: PageProps<"/admin/faturamento">) {
  const params = await searchParams;
  const period: Period = params.periodo === "semana" || params.periodo === "ano" ? params.periodo : "mes";
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const tz = shop.timezone;
  const today = ymdInTz(new Date(), tz);
  const range = periodRange(period, today);
  const prev = previousRange(period, range.start);

  const [list, prevList, sales, prevSales] = await Promise.all([
    loadAppointments(supabase, tz, range.start, range.end),
    loadAppointments(supabase, tz, prev.start, prev.end),
    loadSales(supabase, tz, range.start, range.end),
    loadSales(supabase, tz, prev.start, prev.end),
  ]);

  const done = list.filter((a) => a.status === "completed");
  const serviceRevenue = done.reduce((s, a) => s + a.price_cents, 0);
  const productRevenue = sales.reduce((s, o) => s + o.total_cents, 0);
  const revenue = serviceRevenue + productRevenue;
  const prevRevenue =
    prevList.filter((a) => a.status === "completed").reduce((s, a) => s + a.price_cents, 0) +
    prevSales.reduce((s, o) => s + o.total_cents, 0);
  const expected = list.filter((a) => a.status === "scheduled").reduce((s, a) => s + a.price_cents, 0);
  const lost = list.filter((a) => a.status === "cancelled" || a.status === "no_show").length;
  const ticket = done.length ? Math.round(serviceRevenue / done.length) : 0;
  const change = prevRevenue ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : null;

  const chart = buckets(period, range.start, range.end).map((b) => ({
    ...b,
    value:
      done
        .filter((a) => {
          const d = ymdOf(a.starts_at, tz);
          return d >= b.from && d < b.to;
        })
        .reduce((s, a) => s + a.price_cents, 0) +
      sales
        .filter((o) => {
          const d = ymdOf(o.picked_up_at!, tz);
          return d >= b.from && d < b.to;
        })
        .reduce((s, o) => s + o.total_cents, 0),
  }));
  const maxBar = Math.max(1, ...chart.map((c) => c.value));

  const byBarber = Object.values(
    done.reduce<Record<string, { name: string; value: number; count: number }>>((acc, a) => {
      const k = a.barber_id;
      acc[k] ??= { name: a.barbers?.name ?? "—", value: 0, count: 0 };
      acc[k].value += a.price_cents;
      acc[k].count += 1;
      return acc;
    }, {}),
  ).sort((x, y) => y.value - x.value);
  const maxBarber = Math.max(1, ...byBarber.map((b) => b.value));

  const byService = Object.values(
    done.reduce<Record<string, { name: string; qty: number; total: number }>>((acc, a) => {
      const k = a.services_label ?? a.service_id;
      acc[k] ??= { name: (a.services_label ?? a.services?.name) ?? "—", qty: 0, total: 0 };
      acc[k].qty += 1;
      acc[k].total += a.price_cents;
      return acc;
    }, {}),
  ).sort((x, y) => y.total - x.total);

  const byProduct = Object.values(
    sales
      .flatMap((o) => o.order_items)
      .reduce<Record<string, { name: string; qty: number; total: number }>>((acc, it) => {
        acc[it.product_name] ??= { name: it.product_name, qty: 0, total: 0 };
        acc[it.product_name].qty += it.qty;
        acc[it.product_name].total += it.qty * it.unit_price_cents;
        return acc;
      }, {}),
  ).sort((x, y) => y.total - x.total);

  const prevLabel = period === "semana" ? "a semana passada" : period === "ano" ? "o ano passado" : "o mês passado";

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="eyebrow text-brass">{range.label}</span>
          <h1 className="font-display m-0 text-5xl leading-none">FATURAMENTO</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div role="tablist" className="flex gap-1 rounded-xl bg-card p-1">
            {(
              [
                ["semana", "Semana"],
                ["mes", "Mês"],
                ["ano", "Ano"],
              ] as const
            ).map(([key, label]) => (
              <Link
                key={key}
                role="tab"
                aria-selected={period === key}
                href={`/admin/faturamento?periodo=${key}`}
                className={`flex h-9 items-center rounded-[9px] px-3.5 text-[13px] ${
                  period === key ? "bg-brand font-bold text-ink" : "font-semibold text-muted"
                }`}
              >
                {label}
              </Link>
            ))}
          </div>
          <Link href="/admin/faturamento/caixa" className="btn-primary-sm">
            Caixa do dia
          </Link>
          <a href={`/admin/faturamento/csv?periodo=${period}`} className="btn-ghost">
            Exportar planilha
          </a>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="flex flex-col gap-1 rounded-[18px] bg-brand px-5 py-[18px] text-ink">
          <span className="eyebrow">RECEITA {period === "semana" ? "DA SEMANA" : period === "ano" ? "DO ANO" : "DO MÊS"}</span>
          <span className="font-display text-[40px] leading-none">{formatPrice(revenue)}</span>
          <span className="text-xs font-semibold">
            Serviços {formatPrice(serviceRevenue)} · Produtos {formatPrice(productRevenue)}
          </span>
          <span className="text-xs font-semibold opacity-75">
            {change === null ? "Sem dados do período anterior" : `${change >= 0 ? "+" : ""}${change}% sobre ${prevLabel}`}
          </span>
        </div>
        <Kpi label="Atendimentos" value={String(done.length)} />
        <Kpi label="Ticket médio" value={formatPrice(ticket)} />
        <Kpi label="Faltas e cancelamentos" value={String(lost)} />
      </div>
      {expected > 0 && (
        <p className="-mt-3 text-[13px] text-muted">
          Ainda há {formatPrice(expected)} em horários marcados neste período.
        </p>
      )}

      <div className="flex flex-wrap items-stretch gap-5">
        <section className="card flex min-w-0 flex-[999_1_480px] flex-col gap-4 rounded-[20px] p-5">
          <div className="flex items-baseline justify-between">
            <b className="text-[15px]">
              Receita por {period === "semana" ? "dia" : period === "ano" ? "mês" : "semana"}
            </b>
            <span className="text-xs text-muted">atendimentos e produtos</span>
          </div>
          <div
            role="img"
            aria-label={`Receita: ${chart.map((c) => `${c.label} ${formatPrice(c.value)}`).join(", ")}`}
            className="flex h-56 items-end gap-2"
          >
            {chart.map((c) => (
              <div key={c.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted">
                  {c.value ? formatPrice(c.value).replace("R$", "").trim() : ""}
                </span>
                <span
                  className={`w-full max-w-14 rounded-t-lg ${c.value === maxBar && c.value ? "bg-brand" : "bg-line-2"}`}
                  style={{ height: `${Math.max(2, (c.value / maxBar) * 85)}%` }}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            {chart.map((c) => (
              <span key={c.label} className="min-w-0 flex-1 truncate text-center text-[11px] text-muted">
                {c.label}
              </span>
            ))}
          </div>
        </section>

        <section className="card flex min-w-0 flex-[1_1_280px] flex-col gap-4 rounded-[20px] p-5">
          <b className="text-[15px]">Por barbeiro</b>
          {byBarber.length === 0 && <p className="text-sm text-muted">Nenhum atendimento concluído.</p>}
          {byBarber.map((b) => (
            <div key={b.name} className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm">
                <span>{b.name}</span>
                <b>{formatPrice(b.value)}</b>
              </div>
              <div className="h-2 rounded bg-line">
                <div className="h-2 rounded bg-brand" style={{ width: `${(b.value / maxBarber) * 100}%` }} />
              </div>
              <span className="text-xs text-muted">
                {b.count} {b.count === 1 ? "atendimento" : "atendimentos"}
              </span>
            </div>
          ))}
        </section>
      </div>

      <section className="card flex flex-col gap-3 rounded-[20px] p-5">
        <b className="text-[15px]">Serviços mais vendidos</b>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 font-semibold">Serviço</th>
                <th className="py-2 text-right font-semibold">Quantidade</th>
                <th className="py-2 text-right font-semibold">Preço médio</th>
                <th className="py-2 text-right font-semibold">Receita</th>
              </tr>
            </thead>
            <tbody>
              {byService.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-3 text-muted">
                    Nenhum atendimento concluído.
                  </td>
                </tr>
              )}
              {byService.map((s) => (
                <tr key={s.name} className="border-t border-line">
                  <td className="py-3 font-semibold">{s.name}</td>
                  <td className="py-3 text-right">{s.qty}</td>
                  <td className="py-3 text-right">{formatPrice(Math.round(s.total / s.qty))}</td>
                  <td className="py-3 text-right font-bold text-brand">{formatPrice(s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card flex flex-col gap-3 rounded-[20px] p-5">
        <div className="flex items-baseline justify-between gap-3">
          <b className="text-[15px]">Produtos vendidos</b>
          <span className="text-xs text-muted">
            {sales.length} {sales.length === 1 ? "pedido entregue" : "pedidos entregues"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 font-semibold">Produto</th>
                <th className="py-2 text-right font-semibold">Unidades</th>
                <th className="py-2 text-right font-semibold">Receita</th>
              </tr>
            </thead>
            <tbody>
              {byProduct.length === 0 && (
                <tr>
                  <td colSpan={3} className="py-3 text-muted">
                    Nenhum produto entregue neste período.
                  </td>
                </tr>
              )}
              {byProduct.map((p) => (
                <tr key={p.name} className="border-t border-line">
                  <td className="py-3 font-semibold">{p.name}</td>
                  <td className="py-3 text-right">{p.qty}</td>
                  <td className="py-3 text-right font-bold text-brand">{formatPrice(p.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-muted">
        A receita soma os horários marcados como atendidos na agenda e os pedidos de produtos já retirados pelo cliente.
      </p>
    </main>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-[18px] border border-line bg-card px-5 py-[18px]">
      <span className="text-xs text-muted">{label}</span>
      <span className="font-display text-[40px] leading-none">{value}</span>
    </div>
  );
}
