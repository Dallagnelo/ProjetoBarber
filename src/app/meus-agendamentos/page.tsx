import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Suspense } from "react";
import { Alert, Avatar } from "@/components/ui";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { BackIcon, CalendarIcon, ChatIcon, MapPinIcon, NextIcon, RepeatIcon } from "@/components/icons";
import { getShop, requireUser } from "@/lib/auth";
import { formatDuration, formatPrice, whatsappLink } from "@/lib/format";
import {
  WEEKDAY_LONG,
  dayLabel,
  dayNumber,
  formatTime,
  monthLong,
  monthShort,
  nowMs,
  weekday,
  weekdayShort,
  ymdInTz,
} from "@/lib/time";
import { cancelAppointment, removeWaitlist } from "./actions";
import { PageSkeleton } from "@/components/skeleton";

// dado critico (horarios, estoque, pedidos): nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

export default function MeusAgendamentosPage({
  searchParams,
}: PageProps<"/meus-agendamentos">) {
  return (
    <MobileShell active="agenda" size="medium">
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
      <BottomNav active="agenda" />
    </MobileShell>
  );
}

const OK_MSG: Record<string, string> = {
  agendado: "Agendamento confirmado! Até lá.",
  remarcado: "Horário remarcado com sucesso.",
  cancelado: "Agendamento cancelado.",
};

const FIELDS =
  "id, starts_at, ends_at, status, price_cents, service_id, extra_service_ids, barber_id, services_label, services(name), barbers(name, photo_url)";

async function Content({
  searchParams,
}: Pick<PageProps<"/meus-agendamentos">, "searchParams">) {
  const params = await searchParams;
  const allHistory = params.aba === "historico";
  const ok = typeof params.ok === "string" ? OK_MSG[params.ok] : undefined;
  const erro = typeof params.erro === "string" ? params.erro : undefined;

  const [{ supabase, userId }, shop] = await Promise.all([requireUser("/meus-agendamentos"), getShop()]);
  const tz = shop.timezone;
  const nowIso = new Date().toISOString();
  const todayYmd = ymdInTz(new Date(), tz);

  const [{ data: upcoming }, { data: past }, { data: waiting }] = await Promise.all([
    allHistory
      ? Promise.resolve({ data: [] as never[] })
      : supabase
          .from("appointments")
          .select(FIELDS)
          .eq("client_id", userId)
          .eq("status", "scheduled")
          .gte("starts_at", nowIso)
          .order("starts_at"),
    supabase
      .from("appointments")
      .select(FIELDS)
      .eq("client_id", userId)
      .or(`status.neq.scheduled,starts_at.lt.${nowIso}`)
      .order("starts_at", { ascending: false })
      .limit(allHistory ? 30 : 3),
    allHistory
      ? Promise.resolve({ data: [] as never[] })
      : supabase
          .from("waitlist")
          .select("id, day, barbers(name)")
          .eq("client_id", userId)
          .is("notified_at", null)
          .gte("day", todayYmd)
          .order("day"),
  ]);

  const cancelLimit = nowMs() + shop.min_cancel_hours * 3600000;
  const mapsUrl = shop.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}`
    : null;

  type Appt = NonNullable<typeof past>[number];
  const label = (a: Appt) => a.services_label ?? a.services?.name ?? "Atendimento";
  const minutes = (a: Appt) => Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000);
  const again = (a: Appt) => `/agendar?servicos=${[a.service_id, ...(a.extra_service_ids ?? [])].join(",")}&barbeiro=${a.barber_id}`;
  const canChange = (a: Appt) => new Date(a.starts_at).getTime() > cancelLimit;
  const calendarHref = (a: Appt) => `/meus-agendamentos/calendario/${a.id}`;

  // historico completo
  if (allHistory) {
    return (
      <main className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-5 lg:pt-4">
        <header className="flex items-center gap-3.5">
          <Link
            href="/meus-agendamentos"
            aria-label="Voltar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card"
          >
            <BackIcon size={20} />
          </Link>
          <h1 className="m-0 text-[22px] font-extrabold tracking-[-0.01em]">Já fui</h1>
        </header>
        {!past?.length ? (
          <p className="text-sm text-muted">Depois do seu primeiro corte, ele aparece aqui para você repetir.</p>
        ) : (
          <div className="flex flex-col">
            {past.map((a) => (
              <PastRow key={a.id} a={a} tz={tz} label={label(a)} href={again(a)} />
            ))}
          </div>
        )}
      </main>
    );
  }

  const [hero, ...later] = upcoming ?? [];
  const whatsapp = hero
    ? whatsappLink(
        shop.phone,
        `Olá! Sobre meu horário de ${dayNumber(ymdInTz(new Date(hero.starts_at), tz))}/${ymdInTz(new Date(hero.starts_at), tz).slice(5, 7)} às ${formatTime(new Date(hero.starts_at), tz)}.`,
      )
    : null;

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-5 lg:pt-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="m-0 text-[22px] font-extrabold tracking-[-0.01em]">Meus horários</h1>
        <NotificationBell className="lg:hidden" />
      </header>

      {ok && <Alert kind="ok">{ok}</Alert>}
      {erro && <Alert kind="error">{erro}</Alert>}

      {hero ? (
        <HeroCard
          a={hero}
          tz={tz}
          todayYmd={todayYmd}
          label={label(hero)}
          minutes={minutes(hero)}
          canChange={canChange(hero)}
          calendarHref={calendarHref(hero)}
          mapsUrl={mapsUrl}
          whatsapp={whatsapp}
          minCancelHours={shop.min_cancel_hours}
          phone={shop.phone}
        />
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-[26px] bg-card px-6 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card-2 text-brand">
            <CalendarIcon size={28} />
          </span>
          <b className="text-[17px]">Nenhum horário marcado</b>
          <p className="m-0 max-w-[260px] text-sm text-muted">
            Escolha o serviço, o barbeiro e o horário em menos de um minuto.
          </p>
          <Link href="/agendar" className="btn-primary-sm mt-1 px-6">
            Agendar horário
          </Link>
        </div>
      )}

      {later.length > 0 && (
        <section className="mt-4 flex flex-col">
          <h2 className="section-title mb-1">Depois</h2>
          {later.map((a) => {
            const ymd = ymdInTz(new Date(a.starts_at), tz);
            return (
              <details key={a.id} className="group border-b border-line">
                <summary className="flex cursor-pointer list-none items-center gap-3.5 py-3.5 [&::-webkit-details-marker]:hidden">
                  <span className="flex w-11 shrink-0 flex-col items-center">
                    <span className="font-display text-[28px] leading-[0.9]">{dayNumber(ymd)}</span>
                    <span className="text-[11px] font-bold text-muted">{monthShort(ymd).toLowerCase()}</span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate text-[15px]">{label(a)}</b>
                    <span className="truncate text-[13px] text-muted">
                      {cap(weekdayShort(ymd))}, {formatTime(new Date(a.starts_at), tz)} com {firstName(a.barbers?.name)}
                    </span>
                  </span>
                  <NextIcon size={18} className="shrink-0 text-muted transition-transform group-open:rotate-90" />
                </summary>
                <div className="flex gap-2 pb-4">
                  {canChange(a) ? (
                    <>
                      <Link href={`/agendar?remarcar=${a.id}`} className="btn-ghost flex-1">
                        Remarcar
                      </Link>
                      <CancelForm id={a.id} className="btn-ghost w-full" />
                    </>
                  ) : (
                    <p className="flex-1 text-[13px] text-muted">
                      Faltam menos de {shop.min_cancel_hours}h. Para mudar, fale com a barbearia.
                    </p>
                  )}
                  <a
                    href={calendarHref(a)}
                    aria-label="Salvar na agenda do celular"
                    className="btn-ghost w-11 shrink-0 px-0 text-brand"
                  >
                    <CalendarIcon size={19} />
                  </a>
                </div>
              </details>
            );
          })}
        </section>
      )}

      {!!waiting?.length && (
        <section className="mt-4 flex flex-col">
          <h2 className="section-title mb-1">Lista de espera</h2>
          {waiting.map((w) => (
            <div key={w.id} className="flex items-center gap-3 border-b border-line py-3.5">
              <span className="flex flex-1 flex-col">
                <b className="text-[15px]">
                  {WEEKDAY_LONG[weekday(w.day)]}, {dayNumber(w.day)} de {monthLong(w.day)}
                </b>
                <span className="text-[13px] text-muted">
                  {w.barbers?.name ? `Com ${w.barbers.name}` : "Qualquer barbeiro"}. Avisamos se vagar um horário.
                </span>
              </span>
              <form action={removeWaitlist}>
                <input type="hidden" name="id" value={w.id} />
                <SubmitButton className="text-[13px] font-semibold text-brand" pendingText="Saindo...">
                  Sair
                </SubmitButton>
              </form>
            </div>
          ))}
        </section>
      )}

      {!!past?.length && (
        <section className="mt-4 flex flex-col">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="section-title">Já fui</h2>
            <Link href="/meus-agendamentos?aba=historico" className="text-[13.5px] font-bold text-brand">
              Ver tudo
            </Link>
          </div>
          {past.map((a) => (
            <PastRow key={a.id} a={a} tz={tz} label={label(a)} href={again(a)} />
          ))}
        </section>
      )}
    </main>
  );
}

type Row = {
  id: string;
  starts_at: string;
  status: "scheduled" | "completed" | "cancelled" | "no_show";
  price_cents: number;
  barbers: { name: string; photo_url: string | null } | null;
};

function HeroCard({
  a,
  tz,
  todayYmd,
  label,
  minutes,
  canChange,
  calendarHref,
  mapsUrl,
  whatsapp,
  minCancelHours,
  phone,
}: {
  a: Row;
  tz: string;
  todayYmd: string;
  label: string;
  minutes: number;
  canChange: boolean;
  calendarHref: string;
  mapsUrl: string | null;
  whatsapp: string | null;
  minCancelHours: number;
  phone: string | null;
}) {
  const start = new Date(a.starts_at);
  const ymd = ymdInTz(start, tz);
  const photo = a.barbers?.photo_url;
  const actions = [
    canChange && { href: `/agendar?remarcar=${a.id}`, label: "Remarcar", icon: <RepeatIcon size={21} />, main: true },
    { href: calendarHref, label: "Agenda", icon: <CalendarIcon size={21} />, plain: true },
    mapsUrl && { href: mapsUrl, label: "Como chegar", icon: <MapPinIcon size={21} />, external: true },
    whatsapp && { href: whatsapp, label: "WhatsApp", icon: <ChatIcon size={21} />, external: true },
  ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode; main?: boolean; external?: boolean; plain?: boolean }[];

  return (
    <article className="overflow-hidden rounded-[26px] bg-card">
      <div className="relative h-[228px] bg-card-2">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center pb-10">
            <Avatar name={a.barbers?.name ?? "?"} size={96} />
          </span>
        )}
        <span className="absolute inset-0 bg-gradient-to-b from-black/0 via-black/20 to-black/90" />
        <span className="absolute left-4 top-4 flex h-[30px] items-center gap-[7px] rounded-full bg-black/60 px-3 text-[12.5px] font-extrabold backdrop-blur">
          <span className="h-[7px] w-[7px] rounded-full bg-ok" />
          Confirmado
        </span>
        <div className="absolute inset-x-[18px] bottom-4 flex items-end justify-between gap-3">
          <span className="font-display text-[76px] leading-[0.82] text-brand">{formatTime(start, tz)}</span>
          <span className="text-right text-[14px] font-bold leading-snug">
            {dayLabel(ymd, todayYmd)}
            <br />
            <span className="font-semibold text-muted">
              {cap(weekdayShort(ymd))}, {dayNumber(ymd)} de {monthShort(ymd).toLowerCase()}
            </span>
          </span>
        </div>
      </div>
      <div className="px-[18px] pb-[18px] pt-4">
        <h2 className="m-0 text-[19px] font-bold tracking-[-0.01em]">{label}</h2>
        <p className="mt-1 text-[14px] text-muted">
          com <b className="font-bold text-bone">{a.barbers?.name}</b>, {formatDuration(minutes)}, {formatPrice(a.price_cents)} na
          barbearia
        </p>
        <div className="mt-[18px] grid grid-cols-4 gap-1.5">
          {actions.map((x) => {
            const inner = (
              <>
                <span
                  className={`flex h-[50px] w-[50px] items-center justify-center rounded-full ${
                    x.main ? "bg-brand text-ink" : "bg-card-2 text-brand"
                  }`}
                >
                  {x.icon}
                </span>
                {x.label}
              </>
            );
            const cls = "flex flex-col items-center gap-[7px] text-[11.5px] font-bold";
            return x.main ? (
              <Link key={x.label} href={x.href} className={cls}>
                {inner}
              </Link>
            ) : (
              <a
                key={x.label}
                href={x.href}
                className={cls}
                {...(x.external ? { target: "_blank", rel: "noreferrer" } : {})}
              >
                {inner}
              </a>
            );
          })}
        </div>
        {canChange ? (
          <CancelForm
            id={a.id}
            className="mx-auto mt-4 block text-[13.5px] font-bold text-muted hover:text-bad"
            label="Cancelar horário"
          />
        ) : (
          <p className="mt-4 text-center text-[13px] text-muted">
            Faltam menos de {minCancelHours}h. Para mudar, fale com a barbearia{phone ? ` pelo ${phone}` : ""}.
          </p>
        )}
      </div>
    </article>
  );
}

function PastRow({ a, tz, label, href }: { a: Row; tz: string; label: string; href: string }) {
  const ymd = ymdInTz(new Date(a.starts_at), tz);
  return (
    <div className="flex items-center gap-3.5 border-b border-line py-3">
      <Avatar name={a.barbers?.name ?? "?"} src={a.barbers?.photo_url} size={46} />
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="truncate text-[15px]">{label}</b>
        <span className="truncate text-[13px] text-muted">
          {dayNumber(ymd)} {monthShort(ymd).toLowerCase()} com {firstName(a.barbers?.name)}
          {a.status === "cancelled" && <span className="text-bad">, cancelado</span>}
          {a.status === "no_show" && <span className="text-bad">, faltou</span>}
        </span>
      </span>
      <Link href={href} className="flex h-9 shrink-0 items-center rounded-full border-[1.5px] border-line-2 px-3.5 text-[13px] font-bold">
        Agendar de novo
      </Link>
    </div>
  );
}

function CancelForm({ id, className, label = "Cancelar" }: { id: string; className: string; label?: string }) {
  return (
    <form action={cancelAppointment} className="flex flex-1 justify-center">
      <input type="hidden" name="id" value={id} />
      <SubmitButton
        className={className}
        pendingText="Cancelando..."
        confirm="Cancelar este agendamento?"
        confirmLabel="Sim, cancelar"
        cancelLabel="Manter horário"
        danger
      >
        {label}
      </SubmitButton>
    </form>
  );
}

function cap(s: string) {
  return s.charAt(0) + s.slice(1).toLowerCase();
}

function firstName(name: string | null | undefined) {
  return (name ?? "").split(" ")[0];
}
