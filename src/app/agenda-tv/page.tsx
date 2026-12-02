import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getShop, requireUser } from "@/lib/auth";
import { barberSlots } from "@/lib/slots";
import { longDate, minutesInTz, minutesToTime, timeToMinutes, weekday, ymdInTz, zonedToUtc } from "@/lib/time";
import { TvClock, TvControls } from "./tv-controls";

// Agenda para deixar aberta num monitor ou TV da barbearia: sem menus, letras grandes,
// atualiza sozinha. Sempre busca os dados de novo (nunca reaproveita a versão guardada).
export const unstable_dynamicStaleTime = 0;
export const metadata: Metadata = { title: "Agenda na TV" };

const REFRESH_SECONDS = 30;

type Appt = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: "scheduled" | "completed" | "cancelled" | "no_show";
  client_name: string;
  barber_id: string;
  services_label: string | null;
  services: { name: string } | null;
};

/** Nome curto para tela pública: "Lucas M." (sem telefone nem sobrenome inteiro). */
function shortName(full: string) {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length || parts[0].toLowerCase() === "cliente") return "Cliente";
  const first = parts[0][0].toUpperCase() + parts[0].slice(1).toLowerCase();
  return parts.length > 1 ? `${first} ${parts[parts.length - 1][0].toUpperCase()}.` : first;
}

const service = (a: Appt) => a.services_label ?? a.services?.name ?? "";

export default function AgendaTvPage() {
  return (
    <Suspense fallback={<main className="h-dvh bg-ink" />}>
      <AgendaTv />
    </Suspense>
  );
}

async function AgendaTv() {
  const s = await requireUser("/agenda-tv");
  if (s.profile.role === "client") redirect("/");
  const { supabase, profile } = s;
  const shop = await getShop();
  const tz = shop.timezone;
  const now = new Date();
  const ymd = ymdInTz(now, tz);
  const nowMin = minutesInTz(now, tz);
  const from = zonedToUtc(ymd, 0, tz).toISOString();
  const to = zonedToUtc(ymd, 24 * 60, tz).toISOString();

  const [{ data: barbersAll }, { data: hours }, { data: appts }, { data: offs }, { data: services }] =
    await Promise.all([
      supabase.from("barbers").select("id, name, photo_url, profile_id").eq("active", true).order("name"),
      supabase.from("working_hours").select("barber_id, weekday, start_time, end_time"),
      supabase
        .from("appointments")
        .select("id, starts_at, ends_at, status, client_name, barber_id, services_label, services(name)")
        .gte("starts_at", from)
        .lt("starts_at", to)
        .order("starts_at"),
      supabase.from("time_off").select("barber_id, starts_at, ends_at").lt("starts_at", to).gt("ends_at", from),
      supabase.from("services").select("duration_minutes").eq("active", true),
    ]);

  const wd = weekday(ymd);
  const staff =
    profile.role === "admin" ? (barbersAll ?? []) : (barbersAll ?? []).filter((b) => b.profile_id === profile.id);
  const dayHours = (hours ?? []).filter((h) => h.weekday === wd);
  const list = ((appts ?? []) as Appt[]).filter((a) => a.status !== "cancelled");
  // quem trabalha hoje ou tem horário marcado aparece; os outros somem da tela
  const barbers = staff.filter(
    (b) => dayHours.some((h) => h.barber_id === b.id) || list.some((a) => a.barber_id === b.id),
  );
  const shortest = Math.min(30, ...(services ?? []).map((x) => x.duration_minutes));

  const cols = barbers.map((b) => {
    const mine = list.filter((a) => a.barber_id === b.id);
    const startMin = (a: Appt) => minutesInTz(new Date(a.starts_at), tz);
    const endMin = (a: Appt) => minutesInTz(new Date(a.ends_at), tz);
    const current =
      mine.find((a) => a.status !== "no_show" && startMin(a) <= nowMin && nowMin < endMin(a)) ?? null;
    const next = mine.filter((a) => a.status === "scheduled" && startMin(a) > nowMin && a.id !== current?.id);
    const done = mine.filter((a) => a.status === "completed").length;
    const myHours = dayHours.filter((h) => h.barber_id === b.id);
    const closesAt = myHours.length ? Math.max(...myHours.map((h) => timeToMinutes(h.end_time))) : null;
    const opensAt = myHours.length ? Math.min(...myHours.map((h) => timeToMinutes(h.start_time))) : null;
    const away = (offs ?? []).some(
      (o) => o.barber_id === b.id && new Date(o.starts_at) <= now && now < new Date(o.ends_at),
    );
    const firstFree = barberSlots({
      ymd,
      tz,
      barberId: b.id,
      hours: hours ?? [],
      busy: [...mine.filter((a) => a.status !== "no_show"), ...(offs ?? []).filter((o) => o.barber_id === b.id)],
      duration: shortest,
      interval: Math.max(shortest, shop.slot_interval_minutes),
      now,
    }).find((x) => x.free);
    return {
      b,
      current,
      progress: current
        ? Math.min(1, Math.max(0, (nowMin - startMin(current)) / Math.max(1, endMin(current) - startMin(current))))
        : 0,
      currentEnd: current ? minutesToTime(endMin(current)) : "",
      next,
      done,
      away,
      firstFree: firstFree ? minutesToTime(firstFree.minutes) : null,
      ended: closesAt !== null && nowMin >= closesAt && !current && next.length === 0,
      notYet: opensAt !== null && nowMin < opensAt,
      opensAt: opensAt !== null ? minutesToTime(opensAt) : null,
    };
  });

  const remaining = list.filter((a) => a.status === "scheduled" && minutesInTz(new Date(a.starts_at), tz) > nowMin).length;
  // menos colunas = letras maiores
  const k = barbers.length <= 2 ? 0.88 : barbers.length === 3 ? 0.8 : 0.72;
  const MAX_NEXT = barbers.length >= 4 ? 4 : 3; // quantos cabem sem cortar

  return (
    <main
      className="tv relative flex h-dvh flex-col overflow-hidden bg-ink px-[3vw] pb-[2.4vh] pt-[3vh] text-bone"
      style={{ ["--k" as string]: k }}
    >
      <header className="flex items-end justify-between gap-[3vw] border-b border-brass-dim pb-[2.2vh]">
        <div className="flex items-center gap-[1.4vw]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/logo-mark.png"
            alt=""
            className="rounded-[1.2vh] border border-line bg-black object-cover"
            style={{ width: "8vh", height: "8vh" }}
          />
          <div className="flex flex-col">
            <span className="font-display leading-none tracking-[0.06em]" style={{ fontSize: "6vh" }}>
              {shop.name}
            </span>
            <span className="text-muted first-letter:uppercase" style={{ fontSize: "2.3vh" }}>
              {longDate(ymd)}
            </span>
          </div>
        </div>
        <div className="flex items-end gap-[2.4vw]">
          <div className="flex flex-col items-end pb-[1.2vh]">
            <span className="font-display leading-none text-brand" style={{ fontSize: "5.4vh" }}>
              {remaining}
            </span>
            <span className="text-muted" style={{ fontSize: "1.9vh" }}>
              {remaining === 1 ? "cliente ainda hoje" : "clientes ainda hoje"}
            </span>
          </div>
          <TvClock tz={tz} />
        </div>
      </header>

      {barbers.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-[1.5vh] text-center">
          <span className="font-display leading-none" style={{ fontSize: "9vh" }}>
            Sem expediente hoje
          </span>
          <span className="text-muted" style={{ fontSize: "2.6vh" }}>
            Nenhum barbeiro trabalha neste dia.
          </span>
        </div>
      ) : (
        <div
          className="grid min-h-0 flex-1 gap-[2vw] pt-[3vh]"
          style={{ gridTemplateColumns: `repeat(${barbers.length}, minmax(0, 1fr))` }}
        >
          {cols.map((c) => (
            <section key={c.b.id} className="flex min-h-0 min-w-0 flex-col gap-[2.2vh]" aria-label={c.b.name}>
              {/* barbeiro */}
              <div className="flex items-center gap-[1vw]">
                <Face name={c.b.name} src={c.b.photo_url} live={!!c.current} />
                <div className="flex min-w-0 flex-col">
                  <span className="font-display truncate leading-none" style={{ fontSize: "calc(5.2vh * var(--k))" }}>
                    {c.b.name}
                  </span>
                  <span className="text-muted" style={{ fontSize: "calc(2.1vh * var(--k))" }}>
                    {c.done === 0 ? "Nenhum atendido ainda" : c.done === 1 ? "1 atendido hoje" : `${c.done} atendidos hoje`}
                  </span>
                </div>
              </div>

              {/* cadeira: agora */}
              {c.current ? (
                <div
                  className="flex shrink-0 flex-col justify-center rounded-[2vh] bg-brand px-[1.6vw] pb-[2vh] pt-[1.6vh] text-ink"
                  style={{ minHeight: "calc(17vh * var(--k) + 5vh)" }}
                >
                  <span className="font-semibold" style={{ fontSize: "calc(2.1vh * var(--k))" }}>
                    Na cadeira até {c.currentEnd}
                  </span>
                  <span
                    className="font-display truncate leading-[0.95]"
                    style={{ fontSize: "calc(9vh * var(--k))" }}
                  >
                    {shortName(c.current.client_name)}
                  </span>
                  <span className="truncate font-medium opacity-75" style={{ fontSize: "calc(2.3vh * var(--k))" }}>
                    {service(c.current)}
                  </span>
                  <div className="mt-[1.6vh] h-[0.9vh] overflow-hidden rounded-full bg-ink/15">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${Math.round(c.progress * 100)}%` }} />
                  </div>
                </div>
              ) : (
                <div
                  className="flex shrink-0 flex-col justify-center rounded-[2vh] border-2 border-dashed border-brass-dim px-[1.6vw] py-[2.2vh]"
                  style={{ minHeight: "calc(17vh * var(--k) + 5vh)" }}
                >
                  <span className="font-display leading-none text-brass" style={{ fontSize: "calc(6vh * var(--k))" }}>
                    {c.away
                      ? "Ausente agora"
                      : c.ended
                        ? "Expediente encerrado"
                        : c.notYet
                          ? `Começa às ${c.opensAt}`
                          : "Cadeira livre"}
                  </span>
                  {!c.away && !c.ended && !c.notYet && (
                    <span className="mt-[0.6vh] text-muted" style={{ fontSize: "calc(2.2vh * var(--k))" }}>
                      Pode atender quem chegar agora
                    </span>
                  )}
                </div>
              )}

              {/* próximos */}
              {c.next.length > 0 && (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  <span
                    className="mb-[0.8vh] flex justify-between font-semibold text-muted"
                    style={{ fontSize: "calc(2.1vh * var(--k))" }}
                  >
                    Próximos
                    {c.next.length > MAX_NEXT && <span>mais {c.next.length - MAX_NEXT} depois</span>}
                  </span>
                  <ol className="m-0 flex list-none flex-col p-0">
                    {c.next.slice(0, MAX_NEXT).map((a, i) => (
                      <li
                        key={a.id}
                        className="flex items-baseline gap-[1.2vw] border-t border-line py-[1.3vh]"
                        style={{ opacity: 1 - i * 0.1 }}
                      >
                        <span
                          className="font-display shrink-0 leading-none text-brand"
                          style={{ fontSize: "calc(5.2vh * var(--k))", width: "calc(9.5vh * var(--k))" }}
                        >
                          {minutesToTime(minutesInTz(new Date(a.starts_at), tz))}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-semibold" style={{ fontSize: "calc(3vh * var(--k))" }}>
                            {shortName(a.client_name)}
                          </span>
                          <span className="truncate text-muted" style={{ fontSize: "calc(2vh * var(--k))" }}>
                            {service(a)}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* próximo horário livre (para quem chega sem marcar) */}
              <div className="mt-auto flex shrink-0 items-baseline justify-between gap-3 border-t border-brass-dim pt-[1.4vh]">
                <span className="text-muted" style={{ fontSize: "calc(2.1vh * var(--k))" }}>
                  {c.firstFree ? "Próximo horário livre" : "Hoje"}
                </span>
                <span className="font-display leading-none text-bone" style={{ fontSize: "calc(4.2vh * var(--k))" }}>
                  {c.firstFree ?? (c.ended ? "Até amanhã" : "Agenda cheia")}
                </span>
              </div>
            </section>
          ))}
        </div>
      )}

      <TvControls refreshSeconds={REFRESH_SECONDS} updatedAt={now.toISOString()} tz={tz} />
    </main>
  );
}

function Face({ name, src, live }: { name: string; src: string | null; live: boolean }) {
  const size = "calc(8vh * var(--k))";
  const ring = live ? "ring-[0.4vh] ring-brand ring-offset-[0.4vh] ring-offset-ink" : "";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={`shrink-0 rounded-full bg-line object-cover ${ring}`} style={{ width: size, height: size }} />;
  }
  const ini = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={`font-display flex shrink-0 items-center justify-center rounded-full bg-card-2 ${ring}`}
      style={{ width: size, height: size, fontSize: "calc(3.6vh * var(--k))" }}
    >
      {ini}
    </span>
  );
}
