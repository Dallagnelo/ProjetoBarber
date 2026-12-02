"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Alert, Avatar } from "@/components/ui";
import { BackIcon, CheckIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { formatDuration, formatPrice } from "@/lib/format";
import { barberSlots, worksOn, type Busy, type WorkingRange } from "@/lib/slots";
import {
  WEEKDAY_LONG,
  dayNumber,
  minutesInTz,
  minutesToTime,
  monthLong,
  monthShort,
  weekday,
  weekdayShort,
  ymdInTz,
  zonedToUtc,
} from "@/lib/time";
import { createBooking, joinWaitlist } from "./actions";

type Service = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price_cents: number;
  photo_url?: string | null;
};
type Barber = { id: string; name: string; bio: string | null; photo_url?: string | null };
type Link_ = { barber_id: string; service_id: string };

/**
 * Agendar em uma tela, "horario primeiro": escolhe os servicos e o dia, e ja aparecem
 * os horarios livres de cada barbeiro lado a lado. Tocar num horario escolhe o barbeiro junto.
 */
export function BookingWizard(props: {
  services: Service[];
  barbers: Barber[];
  links: Link_[];
  hours: WorkingRange[];
  tz: string;
  interval: number;
  minCancelHours: number;
  days: string[];
  initialServiceIds: string[];
  initialBarberId: string | null;
  initialYmd: string | null;
  rescheduleId: string | null;
  blocked: { noShows: number; whatsapp: string | null } | null;
  waitlistDays: string[];
}) {
  const { services, barbers, links, hours, tz, interval, days } = props;

  const validServices = props.initialServiceIds.filter((id, i, a) => a.indexOf(id) === i && services.some((s) => s.id === id));
  // barbeiro de antes (remarcar / repetir) aparece primeiro na lista
  const preferred = barbers.some((b) => b.id === props.initialBarberId) ? props.initialBarberId : null;

  const [serviceIds, setServiceIds] = useState<string[]>(validServices);
  const [pickedYmd, setYmd] = useState<string | null>(props.initialYmd);
  const [waitlist, setWaitlist] = useState<string[]>(props.waitlistDays);
  const [slot, setSlot] = useState<{ minutes: number; barberId: string } | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<Record<string, Busy[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // combo: soma tempo e preco dos servicos escolhidos
  const service = useMemo(() => {
    const chosen = serviceIds.map((id) => services.find((s) => s.id === id)).filter((s): s is Service => !!s);
    if (!chosen.length) return null;
    return {
      name: chosen.map((s) => s.name).join(" + "),
      duration_minutes: chosen.reduce((t, s) => t + s.duration_minutes, 0),
      price_cents: chosen.reduce((t, s) => t + s.price_cents, 0),
    };
  }, [serviceIds, services]);
  const serviceKey = serviceIds.join(",");

  // barbeiros que fazem todos os servicos escolhidos (o preferido primeiro)
  const eligible = useMemo(() => {
    const doesAll = (barber: string) => {
      const own = links.filter((l) => l.barber_id === barber);
      return own.length === 0 || serviceIds.every((id) => own.some((l) => l.service_id === id));
    };
    const list = barbers.filter((b) => doesAll(b.id));
    return preferred ? [...list.filter((b) => b.id === preferred), ...list.filter((b) => b.id !== preferred)] : list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barbers, links, serviceKey, preferred]);
  const eligibleKey = eligible.map((b) => b.id).join(",");

  const openDays = useMemo(
    () => days.filter((d) => eligible.some((b) => worksOn(b.id, d, hours))),
    [days, eligible, hours],
  );
  // dia escolhido, ou o primeiro dia aberto
  const ymd = pickedYmd && openDays.includes(pickedYmd) ? pickedYmd : (openDays[0] ?? null);

  // busca os horarios ocupados de todos os barbeiros no dia escolhido
  useEffect(() => {
    if (!serviceKey || !ymd || !eligibleKey) return;
    const ids = eligibleKey.split(",").filter((id) => worksOn(id, ymd, hours));
    let cancelled = false;
    const supabase = createClient();
    const from = zonedToUtc(ymd, 0, tz).toISOString();
    const to = zonedToUtc(ymd, 24 * 60, tz).toISOString();
    Promise.all(
      ids.map((id) =>
        supabase
          .rpc("busy_slots", { p_barber_id: id, p_from: from, p_to: to })
          .then((r) => [id, r.data ?? []] as const),
      ),
    ).then((rows) => {
      if (cancelled) return;
      setBusy((prev) => {
        const next = { ...prev };
        for (const [id, list] of rows) next[`${id}:${ymd}`] = list;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [serviceKey, ymd, eligibleKey, tz, hours]);

  // horarios livres de cada barbeiro no dia (os que ja passaram somem)
  const perBarber = useMemo(() => {
    if (!ymd || !service) return [];
    const now = new Date();
    const nowMin = ymdInTz(now, tz) === ymd ? minutesInTz(now, tz) : -1;
    return eligible.map((b) => {
      const works = worksOn(b.id, ymd, hours);
      const list = busy[`${b.id}:${ymd}`];
      const free =
        works && list
          ? barberSlots({ ymd, tz, barberId: b.id, hours, busy: list, duration: service.duration_minutes, interval })
              .filter((s) => s.free && s.minutes > nowMin)
              .map((s) => s.minutes)
          : [];
      return { barber: b, works, loading: works && !list, free };
    });
  }, [ymd, service, eligible, busy, tz, hours, interval]);

  const loading = perBarber.some((p) => p.loading);
  const anyFree = perBarber.some((p) => p.free.length);
  const chosenBarber = barbers.find((b) => b.id === slot?.barberId) ?? null;

  function toggleService(id: string) {
    setServiceIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
    setSlot(null);
    setError(null);
  }

  function pickDay(d: string) {
    setYmd(d);
    setSlot(null);
    setError(null);
  }

  function enterWaitlist() {
    if (!ymd) return;
    setError(null);
    startTransition(async () => {
      const res = await joinWaitlist({ day: ymd, barberId: null, serviceIds });
      if (res.error) setError(res.error);
      else setWaitlist((w) => [...w, `${ymd}:`]);
    });
  }
  const onWaitlist = !!ymd && waitlist.some((w) => w.startsWith(`${ymd}:`));

  function confirm() {
    if (!service || !slot || !ymd) return;
    setError(null);
    startTransition(async () => {
      const res = await createBooking({
        serviceIds,
        barberId: slot.barberId,
        startsAt: zonedToUtc(ymd, slot.minutes, tz).toISOString(),
        notes,
        rescheduleId: props.rescheduleId,
      });
      if (res?.error) {
        setError(res.error);
        // atualiza os horarios ocupados
        setBusy({});
        setSlot(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  return (
    <main className="flex flex-1 flex-col gap-6 px-5 pt-5 lg:pt-4">
      <header className="flex items-center gap-3.5">
        <Link
          href={props.rescheduleId ? "/meus-agendamentos" : "/"}
          aria-label="Voltar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card"
        >
          <BackIcon size={20} />
        </Link>
        <h1 className="m-0 text-[22px] font-extrabold tracking-[-0.01em]">
          {props.rescheduleId ? "Remarcar horário" : "Agendar"}
        </h1>
      </header>

      {error && <Alert kind="error">{error}</Alert>}
      {props.blocked && (
        <Alert kind="error">
          Seu agendamento online está pausado porque você faltou {props.blocked.noShows}{" "}
          {props.blocked.noShows === 1 ? "vez" : "vezes"} sem avisar. Fale com a barbearia para liberar.
          {props.blocked.whatsapp && (
            <>
              {" "}
              <a href={props.blocked.whatsapp} className="font-semibold underline" target="_blank" rel="noreferrer">
                Chamar no WhatsApp
              </a>
            </>
          )}
        </Alert>
      )}

      {/* Servicos */}
      <section aria-labelledby="t-servicos" className="flex flex-col gap-3">
        <h2 id="t-servicos" className="m-0 flex items-baseline justify-between gap-3 text-[15px] font-extrabold">
          Serviços
          <span className="text-[13px] font-semibold text-muted">
            {service ? `${formatDuration(service.duration_minutes)}, ${formatPrice(service.price_cents)}` : "escolha um ou mais"}
          </span>
        </h2>
        {services.length === 0 ? (
          <p className="text-muted">Nenhum serviço disponível no momento.</p>
        ) : (
          <div className="-mx-5 grid auto-cols-max grid-flow-col grid-rows-2 gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:flex lg:flex-wrap lg:px-0">
            {services.map((s) => {
              const sel = serviceIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => toggleService(s.id)}
                  className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold transition-colors ${
                    sel ? "bg-brand text-ink" : "bg-card hover:bg-card-2"
                  }`}
                >
                  {sel && <CheckIcon size={14} />}
                  {s.name}
                  <span className={`font-semibold ${sel ? "text-ink/60" : "text-muted"}`}>{formatPrice(s.price_cents)}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Dia */}
      <section aria-labelledby="t-dia" className={`flex flex-col gap-3 ${service ? "" : "opacity-40"}`}>
        <h2 id="t-dia" className="m-0 flex items-baseline justify-between gap-3 text-[15px] font-extrabold">
          Dia
          <span className="text-[13px] font-semibold text-muted">{ymd ? monthLong(ymd) : ""}</span>
        </h2>
        {openDays.length === 0 ? (
          <p className="text-sm text-muted">Sem dias disponíveis no momento.</p>
        ) : (
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:px-0">
            {days.map((d, i) => {
              const open = openDays.includes(d);
              const sel = d === ymd;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={!open || !service}
                  aria-pressed={sel}
                  aria-label={`${WEEKDAY_LONG[weekday(d)]}, ${dayNumber(d)} de ${monthLong(d)}`}
                  onClick={() => pickDay(d)}
                  className={`flex h-[72px] w-[58px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[18px] ${
                    sel ? "bg-brand text-ink" : open ? "bg-card hover:bg-card-2" : "border border-line text-faint"
                  }`}
                >
                  <span className={`text-xs font-bold ${!sel && open ? "text-muted" : ""}`}>{i === 0 ? "Hoje" : title(weekdayShort(d))}</span>
                  <span className="font-display text-[28px] leading-none">{dayNumber(d)}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Horarios livres por barbeiro */}
      <section aria-labelledby="t-horarios" className="flex flex-col">
        <h2 id="t-horarios" className="m-0 mb-1 text-[15px] font-extrabold">
          {ymd && service ? `Horários livres ${ymd === days[0] ? "hoje" : `na ${WEEKDAY_LONG[weekday(ymd)].toLowerCase()}`}` : "Horários livres"}
        </h2>
        {!service ? (
          <p className="text-[13px] text-muted">Escolha o serviço para ver os horários de cada barbeiro.</p>
        ) : eligible.length === 0 ? (
          <p className="text-[13px] text-muted">Nenhum barbeiro faz todos esses serviços juntos. Tire um deles.</p>
        ) : (
          <>
            {!loading && !anyFree && (
              <p className="mt-1 text-[13px] text-muted">Todos os horários desse dia estão ocupados. Veja outro dia.</p>
            )}
            <div className="-mx-5 lg:mx-0">
              {perBarber.map(({ barber: b, works, loading: wait, free }) => {
                const mine = slot?.barberId === b.id;
                return (
                  <div key={b.id} className="border-b border-line py-3.5 last:border-0">
                    <div className="flex items-center gap-3 px-5 lg:px-0">
                      <Avatar name={b.name} src={b.photo_url} size={46} active={mine} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="truncate text-[15.5px]">{b.name}</b>
                        {b.bio && <span className="truncate text-[13px] text-muted">{b.bio}</span>}
                      </span>
                      <span className="shrink-0 text-[12.5px] font-bold text-muted">
                        {!works ? "Folga" : wait ? "" : free.length ? `${free.length} ${free.length === 1 ? "livre" : "livres"}` : "Lotado"}
                      </span>
                    </div>
                    {works && (wait || free.length > 0) && (
                      <div className="mt-3 flex gap-2 overflow-x-auto px-5 pb-1 lg:flex-wrap lg:px-0">
                        {wait
                          ? Array.from({ length: 4 }, (_, k) => (
                              <span key={k} className="h-10 w-[68px] shrink-0 animate-pulse rounded-full bg-card" />
                            ))
                          : free.map((m) => {
                              const sel = mine && slot?.minutes === m;
                              return (
                                <button
                                  key={m}
                                  type="button"
                                  aria-pressed={sel}
                                  aria-label={`${minutesToTime(m)} com ${b.name}`}
                                  onClick={() => {
                                    setSlot({ minutes: m, barberId: b.id });
                                    setError(null);
                                  }}
                                  className={`h-10 shrink-0 rounded-full px-4 text-[14px] font-bold transition-colors ${
                                    sel ? "bg-brand text-ink" : "bg-card hover:bg-card-2"
                                  }`}
                                >
                                  {minutesToTime(m)}
                                </button>
                              );
                            })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {!props.rescheduleId && ymd && !loading && (
              onWaitlist ? (
                <p className="mt-3 rounded-2xl border border-brand/40 bg-brand-tint px-4 py-3 text-[13px]">
                  Você está na lista de espera de {dayNumber(ymd)}/{ymd.slice(5, 7)}. Se alguém desmarcar, você recebe um aviso
                  na hora.
                </p>
              ) : (
                <button
                  type="button"
                  className="mt-3 flex flex-col items-start gap-0.5 rounded-2xl border border-dashed border-line-2 px-4 py-3 text-left"
                  disabled={pending}
                  onClick={enterWaitlist}
                >
                  <b className="text-[14px] text-brand">Não achou o horário que queria?</b>
                  <span className="text-[13px] text-muted">
                    Entre na lista de espera de {dayNumber(ymd)}/{ymd.slice(5, 7)}. Se alguém desmarcar, avisamos na hora.
                  </span>
                </button>
              )
            )}
          </>
        )}
      </section>

      {slot && (
        <section className="flex flex-col gap-2">
          <label htmlFor="obs" className="label">
            Observação para o barbeiro (opcional)
          </label>
          <textarea
            id="obs"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            placeholder="Ex.: degradê baixo, manter o topo"
            className="field h-[84px] resize-none"
          />
          <p className="text-[13px] text-muted">Você pode cancelar ou remarcar até {props.minCancelHours}h antes do horário.</p>
        </section>
      )}

      {/* Barra de baixo: resumo + confirmar */}
      <div className="sticky bottom-0 -mx-5 mt-auto flex items-center gap-3.5 border-t border-line bg-ink/95 px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3.5 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:pb-6">
        <span className="flex min-w-0 flex-1 flex-col">
          {slot && ymd && service && chosenBarber ? (
            <>
              <b className="truncate text-[15px]">
                {title(weekdayShort(ymd))}, {dayNumber(ymd)} {monthShort(ymd).toLowerCase()} às {minutesToTime(slot.minutes)}
              </b>
              <span className="truncate text-[13px] text-muted">
                com {chosenBarber.name.split(" ")[0]}, {formatDuration(service.duration_minutes)}, {formatPrice(service.price_cents)}
              </span>
            </>
          ) : service ? (
            <>
              <b className="truncate text-[15px]">{service.name}</b>
              <span className="text-[13px] text-muted">Escolha um horário</span>
            </>
          ) : (
            <>
              <b className="text-[15px]">Nada escolhido ainda</b>
              <span className="text-[13px] text-muted">Comece pelo serviço</span>
            </>
          )}
        </span>
        <button
          type="button"
          className="flex h-12 shrink-0 items-center rounded-full bg-brand px-6 text-[15px] font-extrabold text-ink transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-35"
          disabled={!slot || pending || !!props.blocked}
          onClick={confirm}
        >
          {pending ? "Confirmando..." : props.rescheduleId ? "Remarcar" : "Confirmar"}
        </button>
      </div>
    </main>
  );
}

/** "QUI" -> "Qui" */
function title(s: string) {
  return s.charAt(0) + s.slice(1).toLowerCase();
}
