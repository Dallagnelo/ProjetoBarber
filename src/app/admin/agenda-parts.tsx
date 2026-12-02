import Link from "next/link";
import { BackIcon, NextIcon, PlusIcon } from "@/components/icons";
import { StatusPill } from "@/components/ui";
import { formatPrice, whatsappLink } from "@/lib/format";
import { addDays, longDate, dayNumber, formatTime, weekday, weekdayShort, ymdInTz } from "@/lib/time";
import type { Enums } from "@/lib/supabase/database.types";

export function AgendaHeader({
  ymd,
  view,
  canCreate,
  canBlock = false,
}: {
  ymd: string;
  view: "dia" | "semana";
  canCreate: boolean;
  canBlock?: boolean;
}) {
  const step = view === "semana" ? 7 : 1;
  const weekStart = addDays(ymd, -weekday(ymd));
  const q = (d: string) => `/admin?data=${d}${view === "semana" ? "&visao=semana" : ""}`;
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-display m-0 text-[44px] leading-[0.95] lg:text-[52px]">
          {view === "semana"
            ? `Semana de ${dayNumber(weekStart)}/${weekStart.slice(5, 7)} a ${dayNumber(addDays(weekStart, 6))}/${addDays(weekStart, 6).slice(5, 7)}`
            : longDate(ymd)}
        </h1>
        <span className="text-sm text-muted">{view === "semana" ? "Agenda da semana" : "Agenda do dia"}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href={q(addDays(ymd, -step))}
          aria-label={view === "semana" ? "Semana anterior" : "Dia anterior"}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
        >
          <BackIcon size={20} />
        </Link>
        <Link
          href={view === "semana" ? "/admin?visao=semana" : "/admin"}
          className="flex h-11 items-center rounded-xl border border-line bg-card px-4 text-sm font-semibold"
        >
          Hoje
        </Link>
        <Link
          href={q(addDays(ymd, step))}
          aria-label={view === "semana" ? "Próxima semana" : "Próximo dia"}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
        >
          <NextIcon size={20} />
        </Link>
        <form action="/admin" className="flex">
          {view === "semana" && <input type="hidden" name="visao" value="semana" />}
          <input type="date" name="data" defaultValue={ymd} aria-label="Ir para data" className="field h-11 w-40 py-0" />
          <button className="sr-only">Ir</button>
        </form>
        <div role="tablist" className="flex gap-1 rounded-xl bg-card p-1">
          {(
            [
              ["dia", "Dia", `/admin?data=${ymd}`],
              ["semana", "Semana", `/admin?data=${ymd}&visao=semana`],
            ] as const
          ).map(([key, label, href]) => (
            <Link
              key={key}
              role="tab"
              aria-selected={view === key}
              href={href}
              className={`flex h-9 items-center rounded-[9px] px-3.5 text-[13px] ${
                view === key ? "bg-card-2 font-bold text-bone" : "font-semibold text-muted hover:text-bone"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
        {canBlock && (
          <Link href={`/admin?data=${ymd}&bloquear=1`} scroll={false} className="btn-ghost">
            Bloquear horário
          </Link>
        )}
        <Link href="/agenda-tv" prefetch={false} className="btn-ghost hidden lg:flex" title="Agenda de hoje em letras grandes para deixar aberta num monitor">
          Modo TV
        </Link>
        {canCreate && (
          <Link href={`/admin?data=${ymd}&novo=1`} scroll={false} className="btn-primary-sm">
            <PlusIcon size={18} />
            Novo agendamento
          </Link>
        )}
      </div>
    </header>
  );
}

type WeekAppt = {
  id: string;
  starts_at: string;
  status: Enums<"appointment_status">;
  client_name: string;
  price_cents: number;
  barber_id: string;
  services: { name: string } | null;
  services_label: string | null;
};

export function WeekView({
  ymd,
  tz,
  appts,
  barbers,
}: {
  ymd: string;
  tz: string;
  appts: WeekAppt[];
  barbers: { id: string; name: string }[];
}) {
  const start = addDays(ymd, -weekday(ymd));
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const today = ymdInTz(new Date(), tz);
  return (
    <section className="overflow-x-auto rounded-[20px] border border-line bg-ink-2">
      <div className="grid min-w-[980px] grid-cols-7">
        {days.map((d, i) => {
          const list = appts.filter((a) => ymdInTz(new Date(a.starts_at), tz) === d);
          const active = list.filter((a) => a.status !== "cancelled");
          const total = active.filter((a) => a.status !== "no_show").reduce((s, a) => s + a.price_cents, 0);
          return (
            <div key={d} className={`flex min-h-[420px] flex-col ${i ? "border-l border-line" : ""}`}>
              <Link
                href={`/admin?data=${d}`}
                className={`flex flex-col gap-0.5 border-b border-line px-3 py-3 ${d === today ? "bg-brand text-ink" : ""}`}
              >
                <span className="flex items-baseline justify-between">
                  <span className="text-xs font-bold">{weekdayShort(d)}</span>
                  <span className="font-display text-2xl leading-none">{dayNumber(d)}</span>
                </span>
                <span className={`text-xs ${d === today ? "" : "text-muted"}`}>
                  {active.length} {active.length === 1 ? "horário" : "horários"} · {formatPrice(total)}
                </span>
              </Link>
              <div className="flex flex-col gap-1.5 p-2">
                {list.map((a) => (
                  <Link
                    key={a.id}
                    href={`/admin?data=${d}&sel=${a.id}`}
                    className={`flex flex-col rounded-lg px-2 py-1.5 text-xs ${
                      a.status === "cancelled"
                        ? "text-faint line-through"
                        : a.status === "scheduled"
                          ? "border-l-4 border-brand bg-[#222]"
                          : "bg-card text-muted"
                    }`}
                  >
                    <b className="truncate">
                      {formatTime(new Date(a.starts_at), tz)} · {a.client_name}
                    </b>
                    <span className="truncate text-muted">
                      {(a.services_label ?? a.services?.name)}
                      {barbers.length > 1 ? ` · ${barbers.find((b) => b.id === a.barber_id)?.name ?? ""}` : ""}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function reminderText(opts: {
  clientName: string;
  shopName: string;
  ymd: string;
  time: string;
  service: string;
  barber: string;
  today: string;
}) {
  const first = opts.clientName.trim().split(/\s+/)[0] ?? "";
  const when =
    opts.ymd === opts.today
      ? "hoje"
      : opts.ymd === addDays(opts.today, 1)
        ? "amanhã"
        : longDate(opts.ymd).toLowerCase();
  return `Olá, ${first}! Passando para lembrar do seu horário na ${opts.shopName}: ${when} às ${opts.time}, ${opts.service} com ${opts.barber}. Se precisar remarcar, é só avisar. Até lá!`;
}

export function ReminderLink({ phone, text, compact = false }: { phone: string | null; text: string; compact?: boolean }) {
  const href = whatsappLink(phone, text);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={compact
        ? "shrink-0 rounded-lg border border-line-2 px-2.5 py-1 text-xs font-semibold text-brand transition-colors hover:border-brand" : "btn-ghost"}
    >
      {compact ? "Lembrar" : "Enviar lembrete no WhatsApp"}
    </a>
  );
}

export { StatusPill };
