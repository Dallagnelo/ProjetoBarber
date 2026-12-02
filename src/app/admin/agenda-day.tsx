import Link from "next/link";
import { Avatar } from "@/components/ui";
import { formatPhone } from "@/lib/format";
import { minutesInTz, minutesToTime } from "@/lib/time";
import type { Enums } from "@/lib/supabase/database.types";
import { ReminderLink, reminderText } from "./agenda-parts";

// Altura de 1 minuto na grade: 30 min = 56px, cabe nome + horário sem cortar.
export const PX_PER_MIN = 56 / 30;
const TIME_COL = 60;

export type DayAppt = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: Enums<"appointment_status">;
  client_name: string;
  client_phone: string | null;
  barber_id: string;
  services_label: string | null;
  services: { name: string } | null;
};
type Barber = { id: string; name: string };
type Hours = { barber_id: string; start_time: string; end_time: string };
type Off = { id: string; barber_id: string; starts_at: string; ends_at: string; reason: string | null };

const timeToMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** Nome para exibir: evita o genérico "Cliente" quando há telefone. */
export function clientLabel(a: { client_name: string; client_phone: string | null }) {
  const n = a.client_name?.trim();
  if (n && n.toLowerCase() !== "cliente") return n;
  return formatPhone(a.client_phone) || "Cliente sem nome";
}

const serviceOf = (a: DayAppt) => a.services_label ?? a.services?.name ?? "";

const STATUS_DOT: Record<Enums<"appointment_status">, string> = {
  scheduled: "bg-ok",
  completed: "bg-bone",
  cancelled: "bg-bad",
  no_show: "bg-bad",
};
const STATUS_LABEL: Record<Enums<"appointment_status">, string> = {
  scheduled: "Confirmado",
  completed: "Atendido",
  cancelled: "Cancelado",
  no_show: "Faltou",
};

const CLOSED_BG = "repeating-linear-gradient(135deg, transparent 0 9px, rgba(255,255,255,0.022) 9px 10px)";

export function DayGrid({
  barbers,
  hours,
  offs,
  appts,
  tz,
  from,
  to,
  dayStart,
  dayEnd,
  nowMin,
  selId,
  here,
}: {
  barbers: Barber[];
  hours: Hours[]; // apenas do dia da semana exibido
  offs: Off[];
  appts: DayAppt[];
  tz: string;
  from: string;
  to: string;
  dayStart: number;
  dayEnd: number;
  nowMin: number | null; // minuto atual, se o dia exibido for hoje
  selId?: string;
  here: string;
}) {
  const gridHeight = (dayEnd - dayStart) * PX_PER_MIN;
  const lines = Array.from({ length: (dayEnd - dayStart) / 30 + 1 }, (_, i) => dayStart + i * 30);
  const cols = `${TIME_COL}px repeat(${barbers.length}, minmax(170px, 1fr))`;
  const visible = appts.filter((a) => a.status !== "cancelled");
  const y = (m: number) => (m - dayStart) * PX_PER_MIN;

  return (
    <div style={{ minWidth: TIME_COL + barbers.length * 170 }}>
      {/* cabeçalho fixo com os barbeiros */}
      <div
        className="sticky top-0 z-20 grid h-16 border-b border-line bg-ink-2"
        style={{ gridTemplateColumns: cols }}
      >
        <span />
        {barbers.map((b) => {
          const n = visible.filter((a) => a.barber_id === b.id).length;
          const works = hours.some((h) => h.barber_id === b.id);
          return (
            <div key={b.id} className="flex min-w-0 items-center gap-2.5 border-l border-line px-3.5">
              <Avatar name={b.name} size={32} />
              <span className="flex min-w-0 flex-col leading-tight">
                <b className="truncate text-sm">{b.name}</b>
                <span className="truncate text-xs text-muted">
                  {!works ? "Sem expediente" : n === 0 ? "Livre" : `${n} ${n === 1 ? "horário" : "horários"}`}
                </span>
              </span>
            </div>
          );
        })}
      </div>

      <div className="relative grid" style={{ gridTemplateColumns: cols, height: gridHeight + 12 }}>
        {/* linhas de hora e meia hora */}
        {lines.map((m) => (
          <div
            key={m}
            className={`pointer-events-none absolute right-0 border-t ${m % 60 ? "border-dashed border-[#211e19]" : "border-line"}`}
            style={{ top: y(m), left: m % 60 ? TIME_COL : 0 }}
          >
            {m % 60 === 0 && m < dayEnd && (
              <span className="absolute left-3 top-1.5 text-xs font-semibold tabular-nums text-muted">
                {minutesToTime(m)}
              </span>
            )}
          </div>
        ))}
        <span />

        {barbers.map((b) => {
          const mine = hours
            .filter((h) => h.barber_id === b.id)
            .map((h) => [timeToMin(h.start_time), timeToMin(h.end_time)] as const)
            .sort((p, q) => p[0] - q[0]);
          // faixas fora do expediente (inclui almoço)
          const closed: [number, number][] = [];
          let cursor = dayStart;
          for (const [s, e] of mine) {
            if (s > cursor) closed.push([cursor, s]);
            cursor = Math.max(cursor, e);
          }
          if (cursor < dayEnd) closed.push([cursor, dayEnd]);
          const off = mine.length === 0;
          const myOffs = offs.filter((o) => o.barber_id === b.id);

          return (
            <div key={b.id} className="relative border-l border-line">
              {closed.map(([s, e]) => (
                <div
                  key={s}
                  className="absolute inset-x-0 bg-[#111]"
                  style={{ top: y(s), height: (e - s) * PX_PER_MIN, backgroundImage: CLOSED_BG }}
                />
              ))}
              {off && (
                <span className="sticky top-20 mx-auto mt-4 block w-fit rounded-full border border-line bg-ink-2 px-3 py-1 text-xs font-semibold text-muted">
                  Não atende hoje
                </span>
              )}
              {myOffs.map((o, k) => {
                const s = Math.max(dayStart, new Date(o.starts_at) <= new Date(from) ? dayStart : minutesInTz(new Date(o.starts_at), tz));
                const e = Math.min(dayEnd, new Date(o.ends_at) >= new Date(to) ? dayEnd : minutesInTz(new Date(o.ends_at), tz));
                if (e <= s) return null;
                return (
                  <Link
                    key={k}
                    href={`${here}&bloqueio=${o.id}`}
                    scroll={false}
                    title="Ver ou desbloquear"
                    className="absolute inset-x-1.5 z-[6] flex items-center justify-center rounded-lg border border-dashed border-line-2 bg-ink-2 px-2 text-center text-xs font-semibold text-muted hover:border-brass hover:text-bone"
                    style={{ top: y(s) + 2, height: (e - s) * PX_PER_MIN - 4 }}
                  >
                    {o.reason || "Folga"} · {minutesToTime(s)} às {minutesToTime(e)}
                  </Link>
                );
              })}
              {visible
                .filter((a) => a.barber_id === b.id)
                .map((a) => {
                  const s = minutesInTz(new Date(a.starts_at), tz);
                  const dur = (new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000;
                  const h = Math.max(26, dur * PX_PER_MIN - 4);
                  const short = h < 48;
                  const isSel = a.id === selId;
                  const done = a.status === "completed" || a.status === "no_show";
                  const time = `${minutesToTime(s)}–${minutesToTime(s + dur)}`;
                  const extra = a.status === "no_show" ? " · faltou" : a.status === "completed" ? " · atendido" : "";
                  return (
                    <Link
                      key={a.id}
                      href={`${here}&sel=${a.id}`}
                      scroll={false}
                      title={`${clientLabel(a)} · ${time} · ${serviceOf(a)}${extra}`}
                      className={`absolute inset-x-1.5 z-10 flex overflow-hidden rounded-lg border-l-[3px] px-2.5 transition-colors ${
                        short ? "items-center gap-2" : "flex-col justify-start gap-0.5 py-1.5"
                      } ${
                        isSel
                          ? "border-l-ink bg-brand text-ink ring-2 ring-brand ring-offset-2 ring-offset-ink-2"
                          : done
                            ? "border-l-line-2 bg-card text-muted hover:bg-card-2"
                            : "border-l-brass bg-card-2 hover:bg-[#2c271f]"
                      }`}
                      style={{ top: y(s) + 2, height: h }}
                    >
                      <b className={`min-w-0 truncate text-[13px] leading-5 ${done && !isSel ? "line-through decoration-1" : ""}`}>
                        {clientLabel(a)}
                      </b>
                      <span className={`truncate text-xs leading-4 ${isSel ? "text-ink/80" : "text-muted"} ${short ? "shrink-0" : ""}`}>
                        {short ? minutesToTime(s) : `${time} · ${serviceOf(a)}${extra}`}
                      </span>
                    </Link>
                  );
                })}
            </div>
          );
        })}

        {/* linha do horário atual */}
        {nowMin !== null && nowMin >= dayStart && nowMin <= dayEnd && (
          <div
            className="pointer-events-none absolute right-0 z-[5] flex items-center"
            style={{ top: y(nowMin) - 4, left: TIME_COL - 4 }}
          >
            <span className="h-2 w-2 rounded-full bg-brand" />
            <span className="h-0.5 flex-1 bg-brand" />
          </div>
        )}
      </div>
    </div>
  );
}

export function DayList({
  appts,
  barbers,
  tz,
  ymd,
  today,
  here,
  shopName,
}: {
  appts: DayAppt[];
  barbers: Barber[];
  tz: string;
  ymd: string;
  today: string;
  here: string;
  shopName: string;
}) {
  const barberName = (id: string) => barbers.find((b) => b.id === id)?.name ?? "";
  const canRemind = ymd >= today;
  return (
    <aside className="card flex min-w-0 flex-[1_1_320px] flex-col rounded-[20px] p-5 lg:max-h-[calc(100dvh-120px)] lg:overflow-y-auto">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="section-title">Horários do dia</h2>
        {appts.length > 0 && <span className="text-xs text-muted">{appts.length} no total</span>}
      </div>
      {appts.length === 0 && <p className="mt-3 text-sm text-muted">Nenhum agendamento.</p>}
      {appts.length > 0 && canRemind && (
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Toque em &quot;Lembrar&quot; para mandar o lembrete pronto no WhatsApp do cliente.
        </p>
      )}
      <ul className="m-0 mt-3 flex list-none flex-col p-0">
        {appts.map((a) => {
          const s = minutesToTime(minutesInTz(new Date(a.starts_at), tz));
          const cancelled = a.status === "cancelled";
          return (
            <li key={a.id} className="flex items-start gap-3 border-b border-line py-3 last:border-0">
              <Link href={`${here}&sel=${a.id}`} scroll={false} className="flex min-w-0 flex-1 items-start gap-3">
                <span className={`w-11 shrink-0 pt-px text-sm font-bold tabular-nums ${cancelled ? "text-muted" : "text-brand"}`}>
                  {s}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className={`truncate text-sm ${cancelled ? "text-muted line-through" : ""}`}>{clientLabel(a)}</b>
                  <span className="truncate text-xs text-muted">
                    {serviceOf(a)} · {barberName(a.barber_id)}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-muted">
                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[a.status]}`} />
                    {STATUS_LABEL[a.status]}
                  </span>
                </span>
              </Link>
              {a.status === "scheduled" && canRemind && (
                <ReminderLink
                  compact
                  phone={a.client_phone}
                  text={reminderText({
                    clientName: a.client_name,
                    shopName,
                    ymd,
                    time: s,
                    service: serviceOf(a),
                    barber: barberName(a.barber_id),
                    today,
                  })}
                />
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
