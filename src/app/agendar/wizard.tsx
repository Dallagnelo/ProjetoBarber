"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Alert, Avatar, ServiceThumb } from "@/components/ui";
import { BackIcon, CheckIcon, ClockIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { formatDuration, formatPrice } from "@/lib/format";
import { barberSlots, worksOn, type Busy, type WorkingRange } from "@/lib/slots";
import {
  dayNumber,
  longDate,
  minutesInTz,
  minutesToTime,
  monthLong,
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
          <div className="flex flex-col gap-2.5">
            {services.length === 0 && <p className="text-muted">Nenhum serviço disponível no momento.</p>}
            {services.length > 1 && <p className="-mt-1 text-[13px] text-muted">Pode escolher mais de um. Ex.: corte + barba.</p>}
            {services.map((s) => {
              const sel = serviceIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => toggleService(s.id)}
                  className={`flex items-center gap-3.5 rounded-2xl p-4 text-left ${
                    sel ? "border-2 border-brand bg-brand-tint p-[15px]" : "border border-line bg-card hover:border-line-2"
                  }`}
                >
                  <ServiceThumb src={s.photo_url} size={52} />
                  <span className="flex flex-1 flex-col gap-1">
                    <b className="text-base">{s.name}</b>
                    <span className={`text-[13px] ${sel ? "text-[#C9C4B0]" : "text-muted"}`}>
                      {s.description ? `${s.description} · ` : ""}
                      <span className="whitespace-nowrap">{formatDuration(s.duration_minutes)}</span>
                    </span>
                  </span>
                  <span className={`text-base font-bold ${sel ? "text-brand" : ""}`}>{formatPrice(s.price_cents)}</span>
                  {sel ? <CheckBadge /> : <EmptyBadge />}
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
          <div className="flex flex-col gap-2.5">
            {eligibleBarbers.length > 1 && (
              <button
                type="button"
                aria-pressed={barberId === ANY}
                onClick={() => pickBarber(ANY)}
                className={`flex items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left ${
                  barberId === ANY ? "border-2 border-brand bg-brand-tint" : "border border-dashed border-line-2 bg-card"
                }`}
              >
                <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-line text-brand">
                  <ClockIcon size={24} />
                </span>
                <span className="flex flex-1 flex-col gap-1">
                  <b className="text-base">Qualquer barbeiro</b>
                  <span className="text-[13px] text-muted">Mostra todos os horários livres</span>
                </span>
                {barberId === ANY && <CheckBadge />}
              </button>
            )}
            {eligibleBarbers.length === 0 && <p className="text-muted">Nenhum barbeiro disponível para esse serviço.</p>}
            {eligibleBarbers.map((b) => {
              const sel = b.id === barberId;
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => pickBarber(b.id)}
                  className={`flex items-center gap-3.5 rounded-2xl text-left ${
                    sel
                      ? "border-2 border-brand bg-brand-tint px-[15px] py-[13px]"
                      : "border border-line bg-card px-4 py-3.5 hover:border-line-2"
                  }`}
                >
                  <Avatar name={b.name} active={sel} src={b.photo_url} />
                  <span className="flex flex-1 flex-col gap-1">
                    <b className="text-base">{b.name}</b>
                    <Stars rating={ratingOf(b.id)} />
                    {b.bio && <span className={`text-[13px] ${sel ? "text-[#C9C4B0]" : "text-muted"}`}>{b.bio}</span>}
                  </span>
                  {sel && <CheckBadge />}
                </button>
              );
            })}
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
              <b className="text-[15px] capitalize">{ymd ? monthLong(ymd) : ""}</b>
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
                      className={`flex h-[72px] w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[14px] ${
                        sel
                          ? "bg-brand text-ink"
                          : open
                            ? "border border-line bg-card"
                            : "border border-dashed border-line text-faint"
                      }`}
                    >
                      <span className={`text-xs font-bold ${!sel && open ? "text-muted" : ""}`}>{weekdayShort(d)}</span>
                      <span className="font-display text-[28px] leading-none">{dayNumber(d)}</span>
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
            <section className="card overflow-hidden rounded-[20px]">
              <div className="flex items-center gap-3.5 bg-brand px-5 py-[18px] text-ink">
                <span className="font-display flex h-[52px] w-[52px] items-center justify-center rounded-full bg-ink text-2xl text-brand">
                  {chosenBarber.name
                    .split(/\s+/)
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="eyebrow">SEU BARBEIRO</span>
                  <b className="text-lg">{chosenBarber.name}</b>
                </div>
              </div>
              <dl className="m-0 flex flex-col px-5 py-1.5">
                <Row label="Serviço" value={service.name} />
                <Row label="Data" value={longDate(ymd)} />
                <Row
                  label="Horário"
                  value={`${minutesToTime(slot.minutes)} às ${minutesToTime(slot.minutes + service.duration_minutes)}`}
                />
                <div className="flex justify-between py-3.5">
                  <dt className="text-sm text-muted">Total</dt>
                  <dd className="m-0 text-lg font-bold text-brand">{formatPrice(service.price_cents)}</dd>
                </div>
              </dl>
            </section>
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
          <button type="button" className="btn-primary w-full" onClick={doneServices}>
            Continuar · {formatDuration(service.duration_minutes)} · {formatPrice(service.price_cents)}
          </button>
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
    <section id={id} aria-labelledby={`${id}-t`} className={`flex scroll-mt-4 flex-col gap-3 ${locked ? "opacity-60" : ""}`}>
      <h2 id={`${id}-t`} className="m-0 flex items-center gap-2.5 text-[15px] font-bold">
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] ${
            done ? "bg-brand text-ink" : locked ? "border border-line text-muted" : "border-2 border-brand text-brand"
          }`}
        >
          {done ? <CheckIcon size={14} /> : n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Chosen({ title, detail, onChange }: { title: string; detail: string; onChange: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3">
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
  return <p className="rounded-2xl border border-dashed border-line px-4 py-3.5 text-[13px] text-muted">{text}</p>;
}

function CheckBadge() {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-ink">
      <CheckIcon size={16} />
    </span>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-3.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="m-0 text-right text-sm font-semibold">{value}</dd>
    </div>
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
    { label: "MANHÃ", list: slots.filter((s) => s.minutes < 12 * 60) },
    { label: "TARDE", list: slots.filter((s) => s.minutes >= 12 * 60 && s.minutes < 18 * 60) },
    { label: "NOITE", list: slots.filter((s) => s.minutes >= 18 * 60) },
  ].filter((g) => g.list.length);
  return (
    <>
      {groups.map((g) => (
        <div key={g.label} className="flex flex-col gap-2.5">
          <span className="text-[13px] font-bold tracking-[1px] text-muted">{g.label}</span>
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
                        ? "border border-line bg-card font-semibold"
                        : "border border-dashed border-line text-faint line-through"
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

function EmptyBadge() {
  return <span className="h-7 w-7 shrink-0 rounded-full border-2 border-line-2" aria-hidden />;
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
