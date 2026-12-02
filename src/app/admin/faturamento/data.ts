import { addDays, dayNumber, weekday, ymdInTz, zonedToUtc } from "@/lib/time";
import type { createClient } from "@/lib/supabase/server";

export type Period = "semana" | "mes" | "ano";
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MONTHS_LONG = [
  "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO",
  "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO",
];
const WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function periodRange(period: Period, today: string) {
  if (period === "semana") {
    const start = addDays(today, -weekday(today));
    return { start, end: addDays(start, 7), label: `SEMANA DE ${dayNumber(start)}/${start.slice(5, 7)}` };
  }
  if (period === "ano") {
    const y = today.slice(0, 4);
    return { start: `${y}-01-01`, end: `${Number(y) + 1}-01-01`, label: `ANO DE ${y}` };
  }
  const [y, m] = today.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const end = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { start, end, label: `${MONTHS_LONG[m - 1]} DE ${y}` };
}

export function previousRange(period: Period, start: string) {
  if (period === "semana") return periodRange("semana", addDays(start, -7));
  if (period === "ano") return periodRange("ano", `${Number(start.slice(0, 4)) - 1}-06-01`);
  return periodRange("mes", addDays(start, -1));
}

export async function loadAppointments(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tz: string,
  start: string,
  end: string,
) {
  const { data } = await supabase
    .from("appointments")
    .select("id, starts_at, status, price_cents, client_name, client_phone, barber_id, service_id, services_label, payment_method, services(name), barbers(name)")
    .gte("starts_at", zonedToUtc(start, 0, tz).toISOString())
    .lt("starts_at", zonedToUtc(end, 0, tz).toISOString())
    .order("starts_at")
    .limit(5000);
  return data ?? [];
}

/** Grupos do grafico: dias (semana), semanas (mes) ou meses (ano) */
export function buckets(period: Period, start: string, end: string) {
  const out: { label: string; from: string; to: string }[] = [];
  if (period === "semana") {
    for (let d = start; d < end; d = addDays(d, 1)) out.push({ label: WD[weekday(d)], from: d, to: addDays(d, 1) });
  } else if (period === "mes") {
    let i = 1;
    for (let d = start; d < end; d = addDays(d, 7), i++) {
      const to = addDays(d, 7) < end ? addDays(d, 7) : end;
      out.push({ label: `Sem ${i}`, from: d, to });
    }
  } else {
    const y = start.slice(0, 4);
    for (let m = 1; m <= 12; m++) {
      const from = `${y}-${String(m).padStart(2, "0")}-01`;
      const to = m === 12 ? `${Number(y) + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
      out.push({ label: MONTHS[m - 1], from, to });
    }
  }
  return out;
}

export function ymdOf(iso: string, tz: string) {
  return ymdInTz(new Date(iso), tz);
}

/** Vendas de produtos entregues (pedido retirado) no período, pela data da retirada */
export async function loadSales(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tz: string,
  start: string,
  end: string,
) {
  const { data } = await supabase
    .from("orders")
    .select("id, number, customer_name, customer_phone, picked_up_at, total_cents, payment_method, order_items(product_name, qty, unit_price_cents)")
    .eq("status", "retirado")
    .gte("picked_up_at", zonedToUtc(start, 0, tz).toISOString())
    .lt("picked_up_at", zonedToUtc(end, 0, tz).toISOString())
    .order("picked_up_at")
    .limit(5000);
  return data ?? [];
}
