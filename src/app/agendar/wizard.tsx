"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Alert, Avatar, ServiceThumb, Ticket } from "@/components/ui";
import { BackIcon, CheckIcon, ClockIcon, StarIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { formatDuration, formatPrice } from "@/lib/format";
import { barberSlots, worksOn, type Busy, type WorkingRange } from "@/lib/slots";
import {
  dayNumber,
  minutesInTz,
  minutesToTime,
  monthLong,
  monthShort as monthShortOf,
  WEEKDAY_LONG,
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
type Rating = { barber_id: string; average: number; total: number };
type Link_ = { barber_id: string; service_id: string };

const ANY = "any";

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
  ratings: Rating[];
  blocked: { noShows: number; whatsapp: string | null } | null;
  waitlistDays: string[];
}) {
  const { services, barbers, links, hours, tz, interval, days } = props;

  const validServices = props.initialServiceIds.filter((id, i, a) => a.indexOf(id) === i && services.some((s) => s.id === id));
  const validBarber = barbers.some((b) => b.id === props.initialBarberId) ? props.initialBarberId : null;

  const [serviceIds, setServiceIds] = useState<string[]>(validServices);
  const [barberId, setBarberId] = useState<string | null>(validBarber);
  // secao aberta para troca (servico ou barbeiro ja escolhido); servicos comecam abertos ate confirmar
  const [editing, setEditing] = useState<"service" | "barber" | null>(validServices.length ? null : "service");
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

  const doesAll = (barber: string | null, ids: string[]) => {
    const own = links.filter((l) => l.barber_id === barber);
    return own.length === 0 || ids.every((id) => own.some((l) => l.service_id === id));
  };

  const eligibleBarbers = useMemo(
    () => (serviceIds.length ? barbers.filter((b) => doesAll(b.id, serviceIds)) : barbers),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [barbers, links, serviceKey],
  );
  const ratingOf = (id: string) => props.ratings.find((r) => r.barber_id === id) ?? null;

  const candidateIds = useMemo(
    () => (barberId && barberId !== ANY ? [barberId] : eligibleBarbers.map((b) => b.id)),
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
    if (!serviceKey || !barberId || !ymd || !candidateIds.length) return;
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
  }, [serviceKey, barberId, ymd, candidateIds, tz]);

  // horarios do dia: para "qualquer barbeiro", um horario esta livre se algum barbeiro estiver livre
  const daySlots = useMemo(() => {
    if (!ymd || !service) return [];
    const byMinute = new Map<number, { minutes: number; free: boolean; barberId: string | null }>();
    for (const id of candidateIds) {
      const list = busy[`${id}:${ymd}`];
      if (!list) continue;
      for (const s of barberSlots({
        ymd,
        tz,
        barberId: id,
        hours,
        busy: list,
        duration: service.duration_minutes,
        interval,
      })) {
        const cur = byMinute.get(s.minutes);
        if (!cur) byMinute.set(s.minutes, { minutes: s.minutes, free: s.free, barberId: s.free ? id : null });
        else if (!cur.free && s.free) byMinute.set(s.minutes, { minutes: s.minutes, free: true, barberId: id });
      }
    }
    // horarios de hoje que ja passaram somem (antes apareciam riscados, iguais aos ocupados)
    const now = new Date();
    const nowMin = ymdInTz(now, tz) === ymd ? minutesInTz(now, tz) : -1;
    return [...byMinute.values()].filter((s) => s.minutes > nowMin).sort((a, b) => a.minutes - b.minutes);
  }, [ymd, service, candidateIds, busy, tz, hours, interval]);

  const chosenBarber = barbers.find((b) => b.id === (slot?.barberId ?? barberId)) ?? null;

  function scrollTo(id: string) {
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  function toggleService(id: string) {
    setServiceIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
    setSlot(null);
    setError(null);
  }

  function doneServices() {
    if (!serviceIds.length) return;
    setEditing(null);
    // barbeiro escolhido que nao faz todos os servicos volta a ser escolhido
    const keepBarber = !!barberId && (barberId === ANY || doesAll(barberId, serviceIds));
    if (!keepBarber) setBarberId(null);
    scrollTo(keepBarber ? "sec-horario" : "sec-barbeiro");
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
  const onWaitlist = !!ymd && waitlist.includes(`${ymd}:${barberId === ANY ? "" : (barberId ?? "")}`);

  function pickBarber(id: string) {
    setBarberId(id);
    setSlot(null);
    setEditing(null);
    setError(null);
    scrollTo("sec-horario");
  }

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
        scrollTo("sec-horario");
      }
    });
  }

  const showServices = !service || editing === "service";
  const showBarbers = !!service && (!barberId || editing === "barber");
  const barberLabel = barberId === ANY ? "Qualquer barbeiro" : (barbers.find((b) => b.id === barberId)?.name ?? "");

  return (
    <main className="flex flex-1 flex-col gap-6 px-5 pb-6 pt-7 lg:pt-4">
      <header className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Link
            href={props.rescheduleId ? "/meus-agendamentos" : "/"}
            aria-label="Voltar"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
          >
            <BackIcon size={20} />
          </Link>
          {props.rescheduleId && <span className="text-[13px] font-semibold text-brand">Remarcando horário</span>}
        </div>
        <h1 className="sr-only">{props.rescheduleId ? "Escolha o novo horário" : "Agende seu horário"}</h1>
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

      {/* 1. Servico */}
      <Section n={1} title="Serviços" done={!!service && !showServices} id="sec-servico">
        {showServices ? (
          <div className="flex flex-col gap-2">
            {services.length === 0 && <p className="text-muted">Nenhum serviço disponível no momento.</p>}
            {services.length > 1 && <p className="-mt-1 mb-1 text-[13px] text-muted">Escolha um ou mais. O tempo e o valor somam sozinhos.</p>}
            {services.map((s) => {
              const sel = serviceIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => toggleService(s.id)}
                  className={`flex items-center gap-3.5 rounded-3xl bg-card p-2.5 pr-4 text-left ring-inset transition-shadow ${
                    sel ? "ring-2 ring-brand" : ""
                  }`}
                >
                  <Picked sel={sel}>
                    <ServiceThumb src={s.photo_url} size={64} className="!rounded-2xl" />
                  </Picked>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="text-[16px]">{s.name}</b>
                    <span className="text-[13px] text-muted">
                      <span className="whitespace-nowrap">{formatDuration(s.duration_minutes)}</span>
                      {s.description ? ` · ${s.description}` : ""}
                    </span>
                  </span>
                  <span className={`whitespace-nowrap text-[16px] font-bold ${sel ? "text-brand" : ""}`}>
                    {formatPrice(s.price_cents)}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          service && (
            <Chosen
              title={service.name}
              detail={`${formatDuration(service.duration_minutes)} · ${formatPrice(service.price_cents)}`}
              onChange={() => setEditing("service")}
            />
          )
        )}
      </Section>

      {/* 2. Barbeiro */}
      <Section n={2} title="Barbeiro" done={!!barberId && !showBarbers && !!service} locked={!service} id="sec-barbeiro">
        {!service ? (
          <Locked text="Escolha o serviço primeiro." />
        ) : showBarbers ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {eligibleBarbers.length === 0 && <p className="col-span-full text-muted">Nenhum barbeiro disponível para esse serviço.</p>}
            {eligibleBarbers.map((b) => {
              const sel = b.id === barberId;
              const r = ratingOf(b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => pickBarber(b.id)}
                  className={`relative aspect-[3/4] overflow-hidden rounded-3xl bg-card text-left ${sel ? "ring-[3px] ring-brand" : ""}`}
                >
                  {b.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.photo_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <Avatar name={b.name} size={72} />
                    </span>
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
                  {r && r.total > 0 && (
                    <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-xs font-bold backdrop-blur">
                      <StarIcon size={11} className="fill-brand text-brand" />
                      {Number(r.average).toFixed(1).replace(".", ",")}
                    </span>
                  )}
                  {sel && (
                    <span className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-brand text-ink">
                      <CheckIcon size={15} />
                    </span>
                  )}
                  <span className="absolute inset-x-3 bottom-3 flex flex-col">
                    <b className="truncate text-[16px] leading-tight">{b.name}</b>
                    {b.bio && <span className="line-clamp-2 text-[12px] text-white/70">{b.bio}</span>}
                  </span>
                </button>
              );
            })}
            {eligibleBarbers.length > 1 && (
              <button
                type="button"
                aria-pressed={barberId === ANY}
                onClick={() => pickBarber(ANY)}
                className={`col-span-full flex items-center gap-3.5 rounded-3xl bg-card p-3 text-left ${
                  barberId === ANY ? "ring-2 ring-inset ring-brand" : ""
                }`}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-card-2 text-brand">
                  <ClockIcon size={22} />
                </span>
                <span className="flex flex-1 flex-col">
                  <b className="text-[15px]">Qualquer barbeiro</b>
                  <span className="text-[13px] text-muted">Mostra todos os horários livres</span>
                </span>
                {barberId === ANY && <CheckIcon size={18} className="text-brand" />}
              </button>
            )}
          </div>
        ) : (
          <Chosen
            title={barberLabel}
            detail={barberId === ANY ? "Você vê os horários de todos" : "Seu barbeiro"}
            onChange={() => setEditing("barber")}
          />
        )}
      </Section>

      {/* 3. Dia e horario */}
      <Section n={3} title="Dia e horário" done={!!slot} locked={!service || !barberId} id="sec-horario">
        {!service || !barberId ? (
          <Locked text={!service ? "Escolha o serviço e o barbeiro." : "Escolha o barbeiro."} />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <b className="text-[17px] font-bold capitalize leading-none">{ymd ? monthLong(ymd) : ""}</b>
              <span className="text-[13px] text-muted">{formatDuration(service.duration_minutes)}</span>
            </div>
            {openDays.length === 0 ? (
              <p className="text-muted">Sem dias disponíveis no momento.</p>
            ) : (
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:px-0">
                {days.map((d) => {
                  const open = openDays.includes(d);
                  const sel = d === ymd;
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={!open}
                      aria-pressed={sel}
                      onClick={() => {
                        setYmd(d);
                        setSlot(null);
                      }}
                      className={`flex h-[76px] w-[58px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl ${
                        sel ? "bg-brand text-ink" : open ? "bg-card hover:bg-card-2" : "text-faint"
                      }`}
                    >
                      <span className={`text-xs font-bold ${!sel && open ? "text-muted" : ""}`}>{weekdayShort(d)}</span>
                      <span className={`font-display text-[30px] leading-none ${!open ? "line-through decoration-1" : ""}`}>{dayNumber(d)}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {candidateIds.some((id) => !busy[`${id}:${ymd}`]) ? (
              <p className="text-sm text-muted">Carregando horários...</p>
            ) : (
              <SlotGroups
                waitlist={
                  !props.rescheduleId && ymd ? (
                    onWaitlist ? (
                      <p className="rounded-2xl border border-brand/40 bg-brand-tint px-4 py-3 text-[13px]">
                        Você está na lista de espera de {dayNumber(ymd)}/{ymd.slice(5, 7)}. Se alguém desmarcar, você recebe um
                        aviso na hora.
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
                  ) : null
                }
                slots={daySlots}
                selected={slot?.minutes ?? null}
                onPick={(s) => {
                  if (!s.barberId) return;
                  setSlot({ minutes: s.minutes, barberId: s.barberId });
                  scrollTo("sec-confirmar");
                }}
              />
            )}
          </div>
        )}
      </Section>

      {/* 4. Confirmar */}
      <Section n={4} title="Confirmar" locked={!slot} id="sec-confirmar">
        {!(service && slot && ymd && chosenBarber) ? (
          <Locked text="Escolha um horário para ver o resumo." />
        ) : (
          <div className="flex flex-col gap-4">
            <Ticket ymd={ymd} top={weekdayLong(ymd)} month={monthShortOf(ymd)} hero>
              <span className="font-display block text-[40px] leading-[0.9] text-brand">
                {minutesToTime(slot.minutes)}
                <span className="ml-1.5 text-xl text-muted">até {minutesToTime(slot.minutes + service.duration_minutes)}</span>
              </span>
              <b className="mt-2 block text-[17px]">{service.name}</b>
              <span className="mt-1.5 flex items-center gap-2 text-[13px] text-muted">
                <Avatar name={chosenBarber.name} size={24} src={chosenBarber.photo_url} />
                com <b className="font-semibold text-bone">{chosenBarber.name}</b>
              </span>
              <div className="mt-3 flex items-baseline justify-between border-t border-line-2 pt-2.5 text-[13px] text-muted">
                <span>{formatDuration(service.duration_minutes)} · pagar na barbearia</span>
                <span className="text-[18px] font-bold text-bone">{formatPrice(service.price_cents)}</span>
              </div>
            </Ticket>
            <div className="flex flex-col gap-2">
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
            </div>
            <p className="text-[13px] text-muted">
              Você pode cancelar ou remarcar até {props.minCancelHours}h antes do horário.
            </p>
          </div>
        )}
      </Section>

      <div className="sticky bottom-0 -mx-5 mt-auto border-t border-line bg-ink/95 px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:pb-0">
        {showServices && service ? (
          // servicos escolhidos: o botao de baixo leva para o barbeiro
          <div className="flex h-[62px] items-center gap-3 rounded-full bg-brand pl-5 pr-2 text-ink">
            <span className="flex flex-col leading-tight">
              <small className="text-xs font-semibold text-ink/70">
                {serviceIds.length} {serviceIds.length === 1 ? "serviço" : "serviços"} · {formatDuration(service.duration_minutes)}
              </small>
              <b className="text-[20px] font-extrabold leading-none">{formatPrice(service.price_cents)}</b>
            </span>
            <button
              type="button"
              onClick={doneServices}
              className="ml-auto flex h-[46px] items-center rounded-full bg-ink px-5 text-[15px] font-extrabold text-brand"
            >
              {barberId ? "Continuar" : "Escolher barbeiro"}
            </button>
          </div>
        ) : (
        <button type="button" className="btn-primary w-full" disabled={!slot || pending || !!props.blocked} onClick={confirm}>
          {pending
            ? "Confirmando..."
            : slot && ymd
              ? `Confirmar · ${dayNumber(ymd)}/${ymd.slice(5, 7)} às ${minutesToTime(slot.minutes)}`
              : !service
                ? "Escolha o serviço"
                : !barberId
                  ? "Escolha o barbeiro"
                  : "Escolha um horário"}
        </button>
        )}
      </div>
    </main>
  );
}

function Section({
  n,
  title,
  done = false,
  locked = false,
  id,
  children,
}: {
  n: number;
  title: string;
  done?: boolean;
  locked?: boolean;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className={`flex scroll-mt-4 flex-col gap-3 ${locked ? "opacity-50" : ""}`}>
      <h2 id={`${id}-t`} className="m-0 flex items-baseline justify-between gap-3">
        <span className="section-title">{title}</span>
        {done ? (
          <span className="flex items-center gap-1 text-[13px] font-semibold text-ok">
            <CheckIcon size={14} /> Feito
          </span>
        ) : (
          <span className="text-[13px] text-muted">{n} de 4</span>
        )}
      </h2>
      {children}
    </section>
  );
}

function Chosen({ title, detail, onChange }: { title: string; detail: string; onChange: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-card px-4 py-3.5">
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="truncate text-[15px]">{title}</b>
        <span className="text-[13px] text-muted">{detail}</span>
      </span>
      <button type="button" onClick={onChange} className="text-[13px] font-semibold text-brand">
        Trocar
      </button>
    </div>
  );
}

function Locked({ text }: { text: string }) {
  return <p className="text-[13px] text-muted">{text}</p>;
}

/** Foto/avatar com o selo de escolhido no canto */
function Picked({ sel, round = false, children }: { sel: boolean; round?: boolean; children: React.ReactNode }) {
  return (
    <span className="relative shrink-0">
      {children}
      {sel && (
        <span
          className={`absolute flex h-[22px] w-[22px] items-center justify-center rounded-full bg-brand text-ink ring-[3px] ring-ink ${
            round ? "-bottom-0.5 -right-0.5" : "-bottom-1.5 -right-1.5"
          }`}
        >
          <CheckIcon size={13} />
        </span>
      )}
    </span>
  );
}

type DaySlot = { minutes: number; free: boolean; barberId: string | null };

function SlotGroups({
  slots,
  selected,
  onPick,
  waitlist,
}: {
  slots: DaySlot[];
  selected: number | null;
  onPick: (s: DaySlot) => void;
  waitlist: React.ReactNode;
}) {
  if (!slots.length) return <p className="text-sm text-muted">Sem horários livres nesse dia. Escolha outro dia.</p>;
  if (!slots.some((s) => s.free))
    return (
      <>
        <p className="text-sm text-muted">Todos os horários desse dia estão ocupados.</p>
        {waitlist}
      </>
    );
  const groups = [
    { label: "Manhã", list: slots.filter((s) => s.minutes < 12 * 60) },
    { label: "Tarde", list: slots.filter((s) => s.minutes >= 12 * 60 && s.minutes < 18 * 60) },
    { label: "Noite", list: slots.filter((s) => s.minutes >= 18 * 60) },
  ].filter((g) => g.list.length);
  return (
    <>
      {groups.map((g) => (
        <div key={g.label} className="flex flex-col gap-2.5">
          <span className="text-[13px] font-semibold text-muted">{g.label}</span>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {g.list.map((s) => {
              const sel = s.minutes === selected;
              return (
                <button
                  key={s.minutes}
                  type="button"
                  disabled={!s.free}
                  aria-pressed={sel}
                  onClick={() => onPick(s)}
                  className={`h-11 rounded-xl text-[15px] ${
                    sel
                      ? "bg-brand font-bold text-ink"
                      : s.free
                        ? "bg-card font-semibold hover:bg-card-2"
                        : "text-faint line-through"
                  }`}
                >
                  {minutesToTime(s.minutes)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {waitlist}
    </>
  );
}

function weekdayLong(ymd: string) {
  return WEEKDAY_LONG[weekday(ymd)];
}

export function Stars({ rating }: { rating: Rating | null }) {
  if (!rating || !rating.total) return null;
  return (
    <span className="flex items-center gap-1 text-[13px] font-semibold text-brand">
      ★ {Number(rating.average).toFixed(1).replace(".", ",")}
      <span className="font-normal text-muted">
        ({rating.total} {rating.total === 1 ? "avaliação" : "avaliações"})
      </span>
    </span>
  );
}
