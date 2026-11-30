import { getSession, getShop } from "@/lib/auth";
import { whatsappLink } from "@/lib/format";
import { addDays, minutesInTz, shortDate, timeToMinutes, weekday, ymdInTz } from "@/lib/time";

/** Tudo o que a tela inicial precisa, buscado em paralelo. */
export async function loadHome() {
  const [{ supabase, userId, profile }, shop] = await Promise.all([getSession(), getShop()]);
  const tz = shop.timezone;

  const [{ data: services }, nextAppt, { data: products }, { data: barbers }, { data: hours }, { data: ratings }] =
    await Promise.all([
      supabase
        .from("services")
        .select("id, name, duration_minutes, price_cents, photo_url")
        .eq("active", true)
        .order("sort_order")
        .order("name"),
      userId
        ? supabase
            .from("appointments")
            .select("id, starts_at, status, services_label, services(name), barbers(name, photo_url)")
            .eq("client_id", userId)
            .eq("status", "scheduled")
            .gt("starts_at", new Date().toISOString())
            .order("starts_at")
            .limit(1)
            .maybeSingle()
            .then((r) => r.data)
        : Promise.resolve(null),
      supabase
        .from("products")
        .select(
          "id, name, description, category_id, price_cents, image_path, in_stock, track_stock, stock_qty, product_categories(name)",
        )
        .eq("active", true)
        .eq("in_stock", true)
        .order("sort_order")
        .order("name")
        .limit(6),
      supabase.from("barbers").select("id, name, photo_url").eq("active", true).order("name"),
      supabase.from("working_hours").select("weekday, start_time, end_time, barbers!inner(active)").eq("barbers.active", true),
      supabase.rpc("barber_ratings"),
    ]);

  const ratingList = ratings ?? [];
  const totalReviews = ratingList.reduce((n, r) => n + r.total, 0);
  const avg = totalReviews
    ? ratingList.reduce((n, r) => n + Number(r.average) * r.total, 0) / totalReviews
    : 0;

  return {
    profile,
    shop,
    tz,
    services: services ?? [],
    nextAppt,
    products: (products ?? []).map((p) => ({ ...p, category: p.product_categories?.name ?? null })),
    barbers: (barbers ?? []).map((b) => ({ ...b, rating: ratingList.find((x) => x.barber_id === b.id) ?? null })),
    status: openStatus(hours ?? [], tz),
    totalReviews,
    avg,
    mapsUrl: shop.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}`
      : null,
    waUrl: shop.phone ? whatsappLink(shop.phone, "Olá! Vim pelo app da barbearia.") : null,
  };
}

export type HomeData = Awaited<ReturnType<typeof loadHome>>;

export const rating1 = (n: number) => n.toFixed(1).replace(".", ",");

const WEEKDAY_ABBR = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function hourLabel(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

// Junta os horários de todos os barbeiros e diz se a barbearia está aberta agora.
function openStatus(rows: { weekday: number; start_time: string; end_time: string }[], tz: string) {
  if (!rows.length) return null;
  const byDay = (wd: number) => {
    const list = rows
      .filter((r) => r.weekday === wd)
      .map((r) => [timeToMinutes(r.start_time), timeToMinutes(r.end_time)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const [s, e] of list) {
      const last = merged[merged.length - 1];
      if (last && s <= last[1]) last[1] = Math.max(last[1], e);
      else merged.push([s, e]);
    }
    return merged;
  };
  const now = new Date();
  const today = ymdInTz(now, tz);
  const mins = minutesInTz(now, tz);
  const todays = byDay(weekday(today));
  const current = todays.find(([s, e]) => mins >= s && mins < e);
  if (current) return { open: true, label: `Aberto agora · até ${hourLabel(current[1])}` };
  const later = todays.find(([s]) => s > mins);
  if (later) return { open: false, label: `Fechado · abre às ${hourLabel(later[0])}` };
  for (let i = 1; i <= 7; i++) {
    const day = addDays(today, i);
    const first = byDay(weekday(day))[0];
    if (first) {
      const when = i === 1 ? "amanhã" : WEEKDAY_ABBR[weekday(day)];
      return { open: false, label: `Fechado · abre ${when} às ${hourLabel(first[0])}` };
    }
  }
  return null;
}

/** "Hoje", "Amanhã" ou "SEX 5 DEZ" */
export function dayLabel(iso: string, tz: string) {
  const ymd = ymdInTz(new Date(iso), tz);
  const today = ymdInTz(new Date(), tz);
  if (ymd === today) return "Hoje";
  if (ymd === addDays(today, 1)) return "Amanhã";
  return shortDate(ymd);
}
