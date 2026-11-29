"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Alert, Avatar } from "@/components/ui";
import { BackIcon, CheckIcon, ClockIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { formatDuration, formatPrice } from "@/lib/format";
import { barberSlots, worksOn, type Busy, type WorkingRange } from "@/lib/slots";
import {
  dayNumber,
  longDate,
  minutesToTime,
  monthLong,
  weekdayShort,
  zonedToUtc,
} from "@/lib/time";
import { createBooking } from "./actions";

type Service = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price_cents: number;
};
type Barber = { id: string; name: string; bio: string | null };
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
  initialServiceId: string | null;
  initialBarberId: string | null;
  rescheduleId: string | null;
}) {
  const { services, barbers, links, hours, tz, interval, days } = props;

  const validService = services.some((s) => s.id === props.initialServiceId) ? props.initialServiceId : null;
  const validBarber = barbers.some((b) => b.id === props.initialBarberId) ? props.initialBarberId : null;

  const [serviceId, setServiceId] = useState<string | null>(validService);
  const [barberId, setBarberId] = useState<string | null>(validBarber);
  const [step, setStep] = useState(validService ? (validBarber ? 3 : 2) : 1);
  const [pickedYmd, setYmd] = useState<string | null>(null);
  const [slot, setSlot] = useState<{ minutes: number; barberId: string } | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<Record<string, Busy[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const service = services.find((s) => s.id === serviceId) ?? null;

  const eligibleBarbers = useMemo(() => {
    if (!serviceId) return barbers;
    return barbers.filter((b) => {
      const own = links.filter((l) => l.barber_id === b.id);
      return own.length === 0 || own.some((l) => l.service_id === serviceId);
    });
  }, [barbers, links, serviceId]);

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
    if (step !== 3 || !ymd || !candidateIds.length) return;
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
  }, [step, ymd, candidateIds, tz]);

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
    return [...byMinute.values()].sort((a, b) => a.minutes - b.minutes);
  }, [ymd, service, candidateIds, busy, tz, hours, interval]);

  const chosenBarber = barbers.find((b) => b.id === (slot?.barberId ?? barberId)) ?? null;

  function back() {
    setError(null);
    if (step > 1) setStep(step - 1);
  }

  function confirm() {
    if (!service || !slot || !ymd) return;
    setError(null);
    startTransition(async () => {
      const res = await createBooking({
        serviceId: service.id,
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
        setStep(3);
      }
    });
  }

  const titles = [
    <>QUAL SERVIÇO<br />VOCÊ QUER?</>,
    <>COM QUEM<br />VOCÊ QUER CORTAR?</>,
    <>ESCOLHA O<br />DIA E HORÁRIO</>,
    <>CONFIRA SEU<br />AGENDAMENTO</>,
  ];

  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-7 lg:pt-4">
      <header className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          {step === 1 ? (
            <Link
              href={props.rescheduleId ? "/meus-agendamentos" : "/"}
              aria-label="Voltar"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
            >
              <BackIcon size={20} />
            </Link>
          ) : (
            <button
              type="button"
              onClick={back}
              aria-label="Voltar"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
            >
              <BackIcon size={20} />
            </button>
          )}
          <span className="text-[13px] font-semibold text-muted">
            Passo {step} de 4{props.rescheduleId ? " · Remarcando" : ""}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={`h-1 rounded-sm ${i <= step ? "bg-brand" : "bg-line"}`} />
          ))}
        </div>
        <h1 className="font-display m-0 text-[44px] leading-[0.95]">{titles[step - 1]}</h1>
      </header>

      {error && <Alert kind="error">{error}</Alert>}

      {step === 1 && (
        <>
          <div className="flex flex-1 flex-col gap-2.5">
            {services.length === 0 && <p className="text-muted">Nenhum serviço disponível no momento.</p>}
            {services.map((s) => {
              const sel = s.id === serviceId;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => setServiceId(s.id)}
                  className={`flex items-center gap-3.5 rounded-2xl p-4 text-left ${
                    sel ? "border-2 border-brand bg-brand-tint p-[15px]" : "border border-line bg-card"
                  }`}
                >
                  <span className="flex flex-1 flex-col gap-1">
                    <b className="text-base">{s.name}</b>
                    <span className={`text-[13px] ${sel ? "text-[#C9C4B0]" : "text-muted"}`}>
                      {s.description ? `${s.description} · ` : ""}
                      {formatDuration(s.duration_minutes)}
                    </span>
                  </span>
                  <span className={`text-base font-bold ${sel ? "text-brand" : ""}`}>{formatPrice(s.price_cents)}</span>
                  {sel && <CheckBadge />}
                </button>
              );
            })}
          </div>
          <footer className="flex flex-col gap-3">
            {service && (
              <div className="flex justify-between text-sm">
                <span className="text-muted">1 serviço · {formatDuration(service.duration_minutes)}</span>
                <b>Total {formatPrice(service.price_cents)}</b>
              </div>
            )}
            <button
              type="button"
              className="btn-primary"
              disabled={!service}
              onClick={() => {
                if (barberId && barberId !== ANY && !eligibleBarbers.some((b) => b.id === barberId)) setBarberId(null);
                setStep(2);
              }}
            >
              Continuar
            </button>
          </footer>
        </>
      )}

      {step === 2 && (
        <>
          <div className="flex flex-1 flex-col gap-2.5">
            {eligibleBarbers.length > 1 && (
              <button
                type="button"
                aria-pressed={barberId === ANY}
                onClick={() => setBarberId(ANY)}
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
            {eligibleBarbers.length === 0 && (
              <p className="text-muted">Nenhum barbeiro disponível para esse serviço.</p>
            )}
            {eligibleBarbers.map((b) => {
              const sel = b.id === barberId;
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => setBarberId(b.id)}
                  className={`flex items-center gap-3.5 rounded-2xl text-left ${
                    sel ? "border-2 border-brand bg-brand-tint px-[15px] py-[13px]" : "border border-line bg-card px-4 py-3.5"
                  }`}
                >
                  <Avatar name={b.name} active={sel} />
                  <span className="flex flex-1 flex-col gap-1">
                    <b className="text-base">{b.name}</b>
                    {b.bio && <span className={`text-[13px] ${sel ? "text-[#C9C4B0]" : "text-muted"}`}>{b.bio}</span>}
                  </span>
                  {sel && <CheckBadge />}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={!barberId}
            onClick={() => {
              setSlot(null);
              setStep(3);
            }}
          >
            Continuar
          </button>
        </>
      )}

      {step === 3 && service && (
        <>
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <b className="text-[15px] capitalize">{ymd ? monthLong(ymd) : ""}</b>
              <span className="text-[13px] text-muted">
                {barberId === ANY ? "qualquer barbeiro" : `com ${chosenBarber?.name ?? ""}`} ·{" "}
                {formatDuration(service.duration_minutes)}
              </span>
            </div>
            {openDays.length === 0 ? (
              <p className="text-muted">Sem dias disponíveis. Cadastre o horário de trabalho no painel.</p>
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
          </section>

          <section className="flex flex-1 flex-col gap-2.5">
            {candidateIds.some((id) => !busy[`${id}:${ymd}`]) ? (
              <p className="text-sm text-muted">Carregando horários...</p>
            ) : (
              <SlotGroups
                slots={daySlots}
                selected={slot?.minutes ?? null}
                onPick={(s) => s.barberId && setSlot({ minutes: s.minutes, barberId: s.barberId })}
              />
            )}
          </section>

          <button type="button" className="btn-primary" disabled={!slot} onClick={() => setStep(4)}>
            {slot && ymd
              ? `Continuar · ${weekdayShort(ymd).charAt(0)}${weekdayShort(ymd).slice(1).toLowerCase()} ${dayNumber(ymd)}, ${minutesToTime(slot.minutes)}`
              : "Escolha um horário"}
          </button>
        </>
      )}

      {step === 4 && service && slot && ymd && chosenBarber && (
        <>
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

          <div className="mt-auto flex flex-col gap-2.5">
            <button type="button" className="btn-primary" disabled={pending} onClick={confirm}>
              {pending ? "Confirmando..." : props.rescheduleId ? "Confirmar novo horário" : "Confirmar agendamento"}
            </button>
            <button
              type="button"
              className="flex h-12 items-center justify-center text-[15px] font-semibold"
              onClick={() => setStep(1)}
            >
              Alterar escolhas
            </button>
          </div>
        </>
      )}
    </main>
  );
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
}: {
  slots: DaySlot[];
  selected: number | null;
  onPick: (s: DaySlot) => void;
}) {
  if (!slots.length) return <p className="text-sm text-muted">Sem horários nesse dia.</p>;
  if (!slots.some((s) => s.free)) return <p className="text-sm text-muted">Todos os horários desse dia estão ocupados.</p>;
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
    </>
  );
}
