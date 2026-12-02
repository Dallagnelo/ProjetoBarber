"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Alert, Avatar, ServiceThumb } from "@/components/ui";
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
type DaySlot = { minutes: number; free: boolean; barberId: string | null };

const ANY = "any";

/**
 * Agendar em uma tela, com as pecas da Inicio: capa, barbeiros em cartoes altos,
 * servicos em linhas com foto, dia e horario. O botao amarelo fica preso embaixo com o resumo.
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
  coverUrl: string | null;
  userName: string | null;
}) {
  const { services, barbers, links, hours, tz, interval, days } = props;

  const validServices = props.initialServiceIds.filter((id, i, a) => a.indexOf(id) === i && services.some((s) => s.id === id));
  const validBarber = barbers.some((b) => b.id === props.initialBarberId) ? props.initialBarberId : null;

  const [serviceIds, setServiceIds] = useState<string[]>(validServices);
  // sem barbeiro escolhido, comeca em "qualquer um" para os horarios ja aparecerem
  const [barberId, setBarberId] = useState<string>(validBarber ?? ANY);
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

  const does = (barber: string, serviceId: string) => {
    const own = links.filter((l) => l.barber_id === barber);
    return own.length === 0 || own.some((l) => l.service_id === serviceId);
  };
  const doesAll = (barber: string, ids: string[]) => ids.every((id) => does(barber, id));

  // barbeiros que fazem todos os servicos escolhidos
  const eligibleBarbers = useMemo(
    () => barbers.filter((b) => doesAll(b.id, serviceIds)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [barbers, links, serviceKey],
  );

  const candidateIds = useMemo(
    () => (barberId !== ANY ? [barberId] : eligibleBarbers.map((b) => b.id)),
    [barberId, eligibleBarbers],
  );

  const openDays = useMemo(
    () => days.filter((d) => candidateIds.some((id) => worksOn(id, d, hours))),
    [days, candidateIds, hours],
  );
  // dia escolhido, ou o primeiro dia aberto
  const ymd = pickedYmd && openDays.includes(pickedYmd) ? pickedYmd : (openDays[0] ?? null);

  // busca horarios ocupados do dia escolhido
  useEffect(() => {
    if (!serviceKey || !ymd || !candidateIds.length) return;
    let cancelled = false;
    const supabase = createClient();
    const from = zonedToUtc(ymd, 0, tz).toISOString();
    const to = zonedToUtc(ymd, 24 * 60, tz).toISOString();
    Promise.all(
      candidateIds.map((id) =>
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
  }, [serviceKey, ymd, candidateIds, tz]);

  // horarios do dia: para "qualquer um", um horario esta livre se algum barbeiro estiver livre
  const daySlots = useMemo(() => {
    if (!ymd || !service) return [];
    const byMinute = new Map<number, DaySlot>();
    for (const id of candidateIds) {
      const list = busy[`${id}:${ymd}`];
      if (!list) continue;
      for (const s of barberSlots({ ymd, tz, barberId: id, hours, busy: list, duration: service.duration_minutes, interval })) {
        const cur = byMinute.get(s.minutes);
        if (!cur) byMinute.set(s.minutes, { minutes: s.minutes, free: s.free, barberId: s.free ? id : null });
        else if (!cur.free && s.free) byMinute.set(s.minutes, { minutes: s.minutes, free: true, barberId: id });
      }
    }
    // horarios de hoje que ja passaram somem
    const now = new Date();
    const nowMin = ymdInTz(now, tz) === ymd ? minutesInTz(now, tz) : -1;
    return [...byMinute.values()].filter((s) => s.minutes > nowMin).sort((a, b) => a.minutes - b.minutes);
  }, [ymd, service, candidateIds, busy, tz, hours, interval]);

  const loadingSlots = !!service && !!ymd && candidateIds.some((id) => worksOn(id, ymd, hours) && !busy[`${id}:${ymd}`]);
  const chosenBarber = barbers.find((b) => b.id === (slot?.barberId ?? (barberId !== ANY ? barberId : null))) ?? null;
  const pickedBarberName = barberId === ANY ? null : barbers.find((b) => b.id === barberId)?.name ?? null;

  function toggleService(id: string) {
    const next = serviceIds.includes(id) ? serviceIds.filter((x) => x !== id) : [...serviceIds, id];
    setServiceIds(next);
    // barbeiro que nao faz todos os servicos volta para "qualquer um"
    if (barberId !== ANY && !doesAll(barberId, next)) setBarberId(ANY);
    setSlot(null);
    setError(null);
  }

  function pickBarber(id: string) {
    setBarberId(id);
    setSlot(null);
    setError(null);
  }

  function enterWaitlist() {
    if (!ymd) return;
    setError(null);
    startTransition(async () => {
      const res = await joinWaitlist({ day: ymd, barberId: barberId === ANY ? null : barberId, serviceIds });
      if (res.error) setError(res.error);
      else setWaitlist((w) => [...w, `${ymd}:${barberId === ANY ? "" : barberId}`]);
    });
  }
  const onWaitlist = !!ymd && waitlist.includes(`${ymd}:${barberId === ANY ? "" : barberId}`);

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
    <main className="flex flex-1 flex-col">
      {/* Capa, igual a da Inicio */}
      <section className="relative h-[250px] overflow-hidden lg:mx-5 lg:mt-2 lg:rounded-[28px]">
        {props.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={props.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 bg-[radial-gradient(90%_70%_at_70%_20%,#5a4726,#000)]" />
        )}
        <span className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-black" />
        <div className="relative flex items-center justify-between px-5 pt-5">
          <Link
            href={props.rescheduleId ? "/meus-agendamentos" : "/"}
            aria-label="Voltar"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/60 text-white backdrop-blur"
          >
            <BackIcon size={20} />
          </Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/lion.png" alt="" className="h-12 w-12 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" />
        </div>
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 px-5 pb-6 lg:px-10">
          {props.userName && !props.rescheduleId && (
            <span className="text-[13px] font-medium text-white/70">Olá, {props.userName}</span>
          )}
          {props.rescheduleId && <span className="text-[13px] font-medium text-white/70">Escolha o novo horário</span>}
          <h1 className="m-0 text-[36px] font-bold leading-[1] tracking-[-0.02em] text-white">
            {props.rescheduleId ? "Remarcar horário" : "Agendar horário"}
          </h1>
        </div>
      </section>

      <div className="flex flex-col gap-8 px-5 pt-3 lg:px-10">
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

        {/* Barbeiro: cartoes altos, como "Nossos barbeiros" */}
        <section className="flex flex-col gap-3.5" aria-labelledby="t-barbeiro">
          <Title id="t-barbeiro" title="Barbeiro" />
          <div className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-5 lg:px-0">
            {eligibleBarbers.length > 1 && (
              <BarberCard
                selected={barberId === ANY}
                onClick={() => pickBarber(ANY)}
                name="Qualquer um"
                note="o mais cedo"
                art={
                  <span className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(90%_70%_at_70%_20%,#5a4726,#000)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/lion.png" alt="" className="mb-8 h-14 w-14 object-contain" />
                  </span>
                }
              />
            )}
            {eligibleBarbers.map((b) => (
              <BarberCard
                key={b.id}
                selected={barberId === b.id}
                onClick={() => pickBarber(b.id)}
                name={b.name.split(" ")[0]}
                art={
                  b.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.photo_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center pb-6">
                      <Avatar name={b.name} size={64} />
                    </span>
                  )
                }
              />
            ))}
            {eligibleBarbers.length === 0 && (
              <p className="text-[13px] text-muted">Nenhum barbeiro faz todos esses serviços juntos. Tire um deles.</p>
            )}
          </div>
        </section>

        {/* Servicos: linhas com foto, como na Inicio */}
        <section className="flex flex-col gap-3.5" aria-labelledby="t-servicos">
          <Title id="t-servicos" title="Serviços" note={service ? `${formatDuration(service.duration_minutes)}, ${formatPrice(service.price_cents)}` : "escolha um ou mais"} />
          {services.length === 0 ? (
            <p className="text-muted">Nenhum serviço disponível no momento.</p>
          ) : (
            <div className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:gap-3">
              {services.map((s) => {
                const sel = serviceIds.includes(s.id);
                const notHere = barberId !== ANY && !does(barberId, s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={sel}
                    disabled={notHere}
                    onClick={() => toggleService(s.id)}
                    className={`flex items-center gap-3.5 rounded-3xl bg-card p-2.5 pr-4 text-left ring-inset transition-shadow disabled:opacity-40 ${
                      sel ? "ring-2 ring-brand" : ""
                    }`}
                  >
                    <ServiceThumb src={s.photo_url} size={64} className="!rounded-2xl" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-bold">{s.name}</span>
                      <span className="text-[13px] text-white/50">
                        {notHere ? `${pickedBarberName?.split(" ")[0]} não faz` : formatDuration(s.duration_minutes)}
                      </span>
                    </span>
                    <span className="whitespace-nowrap text-[15px] font-bold text-brand">{formatPrice(s.price_cents)}</span>
                    <span
                      className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full ${
                        sel ? "bg-brand text-ink" : "border-2 border-line-2"
                      }`}
                    >
                      {sel && <CheckIcon size={14} />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Dia */}
        <section className="flex flex-col gap-3.5" aria-labelledby="t-dia">
          <Title id="t-dia" title="Dia" note={ymd ? monthLong(ymd) : undefined} />
          {openDays.length === 0 ? (
            <p className="text-sm text-muted">Sem dias disponíveis no momento.</p>
          ) : (
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
              {days.map((d, i) => {
                const open = openDays.includes(d);
                const sel = d === ymd;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={!open}
                    aria-pressed={sel}
                    aria-label={`${WEEKDAY_LONG[weekday(d)]}, ${dayNumber(d)} de ${monthLong(d)}`}
                    onClick={() => {
                      setYmd(d);
                      setSlot(null);
                    }}
                    className={`flex h-[72px] w-[58px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[18px] ${
                      sel ? "bg-brand text-ink" : open ? "bg-card hover:bg-card-2" : "border border-line text-faint"
                    }`}
                  >
                    <span className={`text-xs font-bold ${!sel && open ? "text-muted" : ""}`}>{i === 0 ? "Hoje" : title(weekdayShort(d))}</span>
                    <span className="text-[24px] font-bold leading-none tracking-[-0.02em]">{dayNumber(d)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Horario */}
        <section className="flex flex-col gap-3.5" aria-labelledby="t-horario">
          <Title
            id="t-horario"
            title="Horário"
            note={pickedBarberName ? `com ${pickedBarberName.split(" ")[0]}` : service ? "com qualquer barbeiro" : undefined}
          />
          {!service ? (
            <p className="text-[13px] text-muted">Escolha o serviço para ver os horários livres.</p>
          ) : loadingSlots ? (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {Array.from({ length: 8 }, (_, k) => (
                <span key={k} className="h-[46px] animate-pulse rounded-full bg-card" />
              ))}
            </div>
          ) : !daySlots.length ? (
            <p className="text-sm text-muted">Sem horários nesse dia. Escolha outro dia.</p>
          ) : (
            <>
              {!daySlots.some((s) => s.free) && <p className="text-sm text-muted">Todos os horários desse dia estão ocupados.</p>}
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {daySlots.map((s) => {
                  const sel = slot?.minutes === s.minutes;
                  return (
                    <button
                      key={s.minutes}
                      type="button"
                      disabled={!s.free}
                      aria-pressed={sel}
                      onClick={() => {
                        if (!s.barberId) return;
                        setSlot({ minutes: s.minutes, barberId: s.barberId });
                        setError(null);
                      }}
                      className={`h-[46px] rounded-full text-[15px] font-bold transition-colors ${
                        sel ? "bg-brand text-ink" : s.free ? "bg-card hover:bg-card-2" : "text-faint line-through"
                      }`}
                    >
                      {minutesToTime(s.minutes)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {service && ymd && !loadingSlots && !props.rescheduleId && (
            onWaitlist ? (
              <p className="rounded-2xl border border-brand/40 bg-brand-tint px-4 py-3 text-[13px]">
                Você está na lista de espera de {dayNumber(ymd)}/{ymd.slice(5, 7)}. Se alguém desmarcar, você recebe um aviso na
                hora.
              </p>
            ) : (
              <button
                type="button"
                className="flex flex-col items-start gap-0.5 rounded-2xl border border-dashed border-line-2 px-4 py-3 text-left"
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
      </div>

      {/* Botao amarelo preso embaixo, com o resumo */}
      <div className="sticky bottom-0 mt-8 border-t border-line bg-ink/95 px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:px-10 lg:pb-8">
        {service && (
          <div className="mb-2.5 flex items-baseline justify-between gap-3 px-1 text-[13px] text-white/60">
            <span className="truncate">
              {service.name}
              {chosenBarber ? ` com ${chosenBarber.name.split(" ")[0]}` : ""}
            </span>
            <b className="whitespace-nowrap text-bone">
              {formatDuration(service.duration_minutes)}, {formatPrice(service.price_cents)}
            </b>
          </div>
        )}
        <button
          type="button"
          className="flex h-14 w-full items-center justify-center rounded-full bg-brand text-[17px] font-bold text-ink transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!slot || pending || !!props.blocked}
          onClick={confirm}
        >
          {pending
            ? "Confirmando..."
            : slot && ymd
              ? `${props.rescheduleId ? "Remarcar para" : "Confirmar"} ${title(weekdayShort(ymd)).toLowerCase()}, ${dayNumber(ymd)} ${monthShort(ymd).toLowerCase()} às ${minutesToTime(slot.minutes)}`
              : !service
                ? "Escolha o serviço"
                : "Escolha um horário"}
        </button>
      </div>
    </main>
  );
}

function Title({ id, title, note }: { id: string; title: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="m-0 text-[20px] font-bold tracking-[-0.01em]">
        {title}
      </h2>
      {note && <span className="text-[13px] font-semibold text-muted">{note}</span>}
    </div>
  );
}

function BarberCard({
  selected,
  onClick,
  name,
  note,
  art,
}: {
  selected: boolean;
  onClick: () => void;
  name: string;
  note?: string;
  art: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`relative aspect-[3/4] w-[36%] shrink-0 snap-start overflow-hidden rounded-3xl bg-card text-left lg:w-auto`}
    >
      {art}
      <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
      {selected && <span className="pointer-events-none absolute inset-0 rounded-3xl ring-[3px] ring-inset ring-brand" />}
      {selected && (
        <span className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-brand text-ink">
          <CheckIcon size={15} />
        </span>
      )}
      <span className="absolute inset-x-3 bottom-3 flex flex-col">
        <span className="text-[17px] font-bold leading-tight">{name}</span>
        {selected ? (
          <span className="text-xs font-semibold text-brand">Escolhido</span>
        ) : (
          note && <span className="text-xs font-medium text-white/70">{note}</span>
        )}
      </span>
    </button>
  );
}

/** "QUI" -> "Qui" */
function title(s: string) {
  return s.charAt(0) + s.slice(1).toLowerCase();
}
