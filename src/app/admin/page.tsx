import Link from "next/link";
import { Modal } from "@/components/modal";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Avatar, StatusPill } from "@/components/ui";
import { getShop, requireStaff } from "@/lib/auth";
import { formatPhone, formatPrice } from "@/lib/format";
import { barberSlots } from "@/lib/slots";
import {
  addDays,
  isYmd,
  minutesInTz,
  minutesToTime,
  timeToMinutes,
  weekday,
  ymdInTz,
  zonedToUtc,
} from "@/lib/time";
import { createWalkIn, setAppointmentStatus } from "./actions";
import { AgendaHeader, ReminderLink, reminderText, WeekView } from "./agenda-parts";

const PX_PER_MIN = 44 / 30;

export default async function AgendaPage({ searchParams }: PageProps<"/admin">) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const [{ supabase, profile }, shop] = await Promise.all([requireStaff(), getShop()]);
  const tz = shop.timezone;
  const today = ymdInTz(new Date(), tz);
  const ymd = isYmd(one("data")) ? one("data")! : today;
  const selId = one("sel");
  const showNew = one("novo") === "1" && profile.role === "admin";
  const here = `/admin?data=${ymd}`;
  const view = one("visao") === "semana" ? "semana" : "dia";

  if (view === "semana") {
    const weekStart = addDays(ymd, -weekday(ymd));
    const [{ data: wb }, { data: wa }] = await Promise.all([
      supabase.from("barbers").select("id, name, profile_id").eq("active", true).order("name"),
      supabase
        .from("appointments")
        .select("id, starts_at, status, client_name, price_cents, barber_id, services_label, services(name)")
        .gte("starts_at", zonedToUtc(weekStart, 0, tz).toISOString())
        .lt("starts_at", zonedToUtc(addDays(weekStart, 7), 0, tz).toISOString())
        .order("starts_at"),
    ]);
    const myBarbers = profile.role === "admin" ? (wb ?? []) : (wb ?? []).filter((b) => b.profile_id === profile.id);
    return (
      <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
        <AgendaHeader ymd={ymd} view="semana" canCreate={profile.role === "admin"} />
        <WeekView ymd={ymd} tz={tz} appts={wa ?? []} barbers={myBarbers} />
      </main>
    );
  }

  const from = zonedToUtc(ymd, 0, tz).toISOString();
  const to = zonedToUtc(ymd, 24 * 60, tz).toISOString();

  const [{ data: barbersAll }, { data: hours }, { data: appts }, { data: offs }, { data: services }] =
    await Promise.all([
      supabase.from("barbers").select("id, name, profile_id").eq("active", true).order("name"),
      supabase.from("working_hours").select("barber_id, weekday, start_time, end_time"),
      supabase
        .from("appointments")
        .select("id, starts_at, ends_at, status, client_name, client_phone, client_id, notes, price_cents, barber_id, services_label, services(name)")
        .gte("starts_at", from)
        .lt("starts_at", to)
        .order("starts_at"),
      supabase.from("time_off").select("barber_id, starts_at, ends_at, reason").lt("starts_at", to).gt("ends_at", from),
      supabase.from("services").select("id, name, duration_minutes").eq("active", true).order("sort_order").order("name"),
    ]);

  const barbers =
    profile.role === "admin" ? (barbersAll ?? []) : (barbersAll ?? []).filter((b) => b.profile_id === profile.id);
  const list = appts ?? [];
  const active = list.filter((a) => a.status !== "cancelled");
  const wd = weekday(ymd);
  const dayHours = (hours ?? []).filter((h) => h.weekday === wd && barbers.some((b) => b.id === h.barber_id));

  // KPIs
  const revenue = active.filter((a) => a.status !== "no_show").reduce((s, a) => s + a.price_cents, 0);
  const cancels = list.filter((a) => a.status === "cancelled" || a.status === "no_show").length;
  const shortest = Math.min(30, ...(services ?? []).map((s) => s.duration_minutes));
  const freeSlots = barbers.reduce(
    (sum, b) =>
      sum +
      barberSlots({
        ymd,
        tz,
        barberId: b.id,
        hours: hours ?? [],
        busy: [...active, ...(offs ?? []).filter((o) => o.barber_id === b.id)].filter(
          (x) => x.barber_id === b.id,
        ),
        duration: shortest,
        interval: Math.max(shortest, shop.slot_interval_minutes),
      }).filter((s) => s.free).length,
    0,
  );

  // faixa de horas da grade
  const starts = dayHours.map((h) => timeToMinutes(h.start_time));
  const ends = dayHours.map((h) => timeToMinutes(h.end_time));
  const apptMins = active.map((a) => minutesInTz(new Date(a.starts_at), tz));
  const dayStart = Math.floor(Math.min(starts.length ? Math.min(...starts) : 9 * 60, ...apptMins, 24 * 60) / 60) * 60;
  const dayEnd = Math.ceil(Math.max(ends.length ? Math.max(...ends) : 19 * 60, ...apptMins.map((m) => m + 30)) / 60) * 60;
  const gridHeight = (dayEnd - dayStart) * PX_PER_MIN;
  const lines = Array.from({ length: (dayEnd - dayStart) / 30 + 1 }, (_, i) => dayStart + i * 30);

  const selected = list.find((a) => a.id === selId) ?? null;
  const selBarber = barbers.find((b) => b.id === selected?.barber_id);
  let visits = 0;
  if (selected?.client_id) {
    const { count } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("client_id", selected.client_id)
      .eq("status", "completed");
    visits = count ?? 0;
  }

  const err = one("erro");
  const ok = one("ok");

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <AgendaHeader ymd={ymd} view="dia" canCreate={profile.role === "admin"} />

      {err && !showNew && !selected && <Alert kind="error">{err}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Kpi label="RECEITA PREVISTA" value={formatPrice(revenue)} hot />
        <Kpi label="Agendamentos" value={String(active.length)} />
        <Kpi label="Horários livres" value={String(freeSlots)} />
        <Kpi label="Cancelamentos" value={String(cancels)} />
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section
          aria-label="Agenda por barbeiro"
          className="min-w-0 flex-[999_1_560px] overflow-x-auto rounded-[20px] border border-line bg-[#141414]"
        >
          {barbers.length === 0 ? (
            <p className="p-6 text-muted">
              Nenhum barbeiro ativo.{" "}
              {profile.role === "admin" && (
                <Link href="/admin/cadastros?aba=barbeiros&novo=1" className="font-semibold text-brand">
                  Cadastrar barbeiro
                </Link>
              )}
            </p>
          ) : (
            <div style={{ minWidth: 64 + barbers.length * 170 }}>
              <div
                className="grid h-14 border-b border-line"
                style={{ gridTemplateColumns: `64px repeat(${barbers.length}, minmax(160px, 1fr))` }}
              >
                <span />
                {barbers.map((b, i) => (
                  <div key={b.id} className={`flex items-center gap-2.5 px-3.5 ${i ? "border-l border-line" : ""}`}>
                    <Avatar name={b.name} size={30} active={i === 0} />
                    <b className="truncate text-sm">{b.name}</b>
                  </div>
                ))}
              </div>
              <div
                className="relative grid"
                style={{
                  gridTemplateColumns: `64px repeat(${barbers.length}, minmax(160px, 1fr))`,
                  height: gridHeight,
                }}
              >
                {lines.map((m) => (
                  <div
                    key={m}
                    className="pointer-events-none absolute inset-x-0 border-t"
                    style={{ top: (m - dayStart) * PX_PER_MIN, borderColor: m % 60 ? "#1E1E1E" : "#2A2A2A" }}
                  >
                    {m % 60 === 0 && m < dayEnd && (
                      <span className="absolute left-3 top-1.5 text-xs font-semibold text-muted">
                        {minutesToTime(m)}
                      </span>
                    )}
                  </div>
                ))}
                <span />
                {barbers.map((b, i) => {
                  const mine = (hours ?? [])
                    .filter((h) => h.barber_id === b.id && h.weekday === wd)
                    .map((h) => [timeToMinutes(h.start_time), timeToMinutes(h.end_time)] as const)
                    .sort((x, y) => x[0] - y[0]);
                  // faixas fora do expediente (inclui almoco)
                  const closed: [number, number][] = [];
                  let cursor = dayStart;
                  for (const [s, e] of mine) {
                    if (s > cursor) closed.push([cursor, s]);
                    cursor = Math.max(cursor, e);
                  }
                  if (cursor < dayEnd) closed.push([cursor, dayEnd]);
                  const myOffs = (offs ?? []).filter((o) => o.barber_id === b.id);
                  return (
                    <div key={b.id} className={`relative ${i ? "border-l border-line" : ""}`}>
                      {closed.map(([s, e]) => (
                        <div
                          key={s}
                          className="absolute inset-x-0"
                          style={{
                            top: (s - dayStart) * PX_PER_MIN,
                            height: (e - s) * PX_PER_MIN,
                            background: "repeating-linear-gradient(135deg, #161616 0 8px, #131313 8px 16px)",
                          }}
                        />
                      ))}
                      {myOffs.map((o, k) => {
                        const s = Math.max(dayStart, new Date(o.starts_at) <= new Date(from) ? dayStart : minutesInTz(new Date(o.starts_at), tz));
                        const e = Math.min(dayEnd, new Date(o.ends_at) >= new Date(to) ? dayEnd : minutesInTz(new Date(o.ends_at), tz));
                        if (e <= s) return null;
                        return (
                          <div
                            key={k}
                            className="absolute inset-x-2 flex items-center justify-center rounded-[10px] text-center text-xs font-semibold text-muted"
                            style={{
                              top: (s - dayStart) * PX_PER_MIN + 4,
                              height: (e - s) * PX_PER_MIN - 8,
                              background: "repeating-linear-gradient(135deg, #1A1A1A 0 8px, #161616 8px 16px)",
                            }}
                          >
                            {o.reason || "Folga"} · {minutesToTime(s)} às {minutesToTime(e)}
                          </div>
                        );
                      })}
                      {list
                        .filter((a) => a.barber_id === b.id && a.status !== "cancelled")
                        .map((a) => {
                          const s = minutesInTz(new Date(a.starts_at), tz);
                          const e = s + (new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000;
                          const isSel = a.id === selId;
                          const done = a.status === "completed" || a.status === "no_show";
                          return (
                            <Link
                              key={a.id}
                              href={`${here}&sel=${a.id}`}
                              scroll={false}
                              className={`absolute inset-x-1.5 flex flex-col overflow-hidden rounded-[10px] px-2.5 py-1.5 text-left leading-tight ${
                                isSel
                                  ? "bg-brand text-ink shadow-[0_0_0_2px_#0E0E0E,0_0_0_4px_#FFC700]"
                                  : done
                                    ? "border border-line bg-[#1C1C1C] text-muted"
                                    : "border border-line-2 border-l-4 border-l-brand bg-[#222]"
                              }`}
                              style={{ top: (s - dayStart) * PX_PER_MIN + 3, height: Math.max(24, (e - s) * PX_PER_MIN - 6) }}
                            >
                              <b className="truncate text-[13px]">{a.client_name}</b>
                              <span className={`truncate text-xs ${isSel ? "" : "text-muted"}`}>
                                {minutesToTime(s)} · {(a.services_label ?? a.services?.name)}
                                {a.status === "no_show" ? " · faltou" : a.status === "completed" ? " · atendido" : ""}
                              </span>
                            </Link>
                          );
                        })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {showNew && (
          <Modal title="NOVO AGENDAMENTO" eyebrow="BALCÃO OU TELEFONE" closeHref={here} error={err}>
            <form action={createWalkIn} className="flex flex-col gap-3">
              <input type="hidden" name="date" value={ymd} />
              <Field label="Cliente">
                <input name="client_name" required className="field" />
              </Field>
              <Field label="WhatsApp">
                <input name="client_phone" type="tel" className="field" />
              </Field>
              <Field label="Serviço">
                <select name="service_id" required className="field">
                  {(services ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Mais serviços (opcional)">
                <div className="flex flex-wrap gap-2">
                  {(services ?? []).map((s) => (
                    <label key={s.id} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[13px]">
                      <input type="checkbox" name="extra_service_ids" value={s.id} className="accent-[#ffc700]" />
                      {s.name}
                    </label>
                  ))}
                </div>
              </Field>
              <Field label="Barbeiro">
                <select name="barber_id" required className="field">
                  {barbers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Horário">
                <input name="time" type="time" required step={300} className="field" />
              </Field>
              <Field label="Observação">
                <input name="notes" className="field" />
              </Field>
              <SubmitButton className="btn-primary-sm mt-1">Salvar agendamento</SubmitButton>
            </form>
          </Modal>
        )}
        {!showNew && selected && (
          <Modal
            title={selected.client_name.toUpperCase()}
            eyebrow={<StatusPill status={selected.status} />}
            closeHref={here}
            error={err}
          >
            <div className="flex flex-col gap-1">
              <span className="text-sm text-muted">
                {formatPhone(selected.client_phone) || "Sem telefone"}
                {selected.client_id ? ` · ${visits + (selected.status === "completed" ? 0 : 1)}º atendimento` : " · balcão"}
              </span>
            </div>
            <dl className="m-0 flex flex-col">
              <DRow label="Serviço" value={(selected.services_label ?? selected.services?.name) ?? ""} />
              <DRow
                label="Horário"
                value={`${minutesToTime(minutesInTz(new Date(selected.starts_at), tz))} às ${minutesToTime(
                  minutesInTz(new Date(selected.ends_at), tz),
                )}`}
              />
              <DRow label="Barbeiro" value={selBarber?.name ?? ""} />
              <div className="flex justify-between py-3">
                <dt className="text-sm text-muted">Valor</dt>
                <dd className="m-0 text-base font-bold text-brand">{formatPrice(selected.price_cents)}</dd>
              </div>
            </dl>
            {selected.notes && (
              <div className="rounded-xl bg-ink p-3 text-[13px] leading-normal text-[#C4C4C4]">“{selected.notes}”</div>
            )}
            <ReminderLink
              phone={selected.client_phone}
              text={reminderText({
                clientName: selected.client_name,
                shopName: shop.name,
                ymd,
                time: minutesToTime(minutesInTz(new Date(selected.starts_at), tz)),
                service: (selected.services_label ?? selected.services?.name) ?? "",
                barber: selBarber?.name ?? "",
                today,
              })}
            />
            <div className="flex flex-col gap-2">
              {selected.status === "scheduled" ? (
                <>
                  <StatusButton id={selected.id} status="completed" ret={here} className="btn-primary-sm">
                    Marcar como atendido
                  </StatusButton>
                  <div className="flex gap-2">
                    <StatusButton id={selected.id} status="no_show" ret={here} className="btn-ghost flex-1">
                      Faltou
                    </StatusButton>
                    <StatusButton
                      id={selected.id}
                      status="cancelled"
                      ret={here}
                      className="btn-ghost flex-1 text-bad"
                      confirm="Cancelar este agendamento?"
                    >
                      Cancelar
                    </StatusButton>
                  </div>
                </>
              ) : (
                <StatusButton id={selected.id} status="scheduled" ret={here} className="btn-ghost">
                  Voltar para confirmado
                </StatusButton>
              )}
            </div>
          </Modal>
        )}
          <aside className="card flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-[20px] p-5">
            <span className="eyebrow text-brand">HORÁRIOS DO DIA</span>
            {list.length === 0 && <p className="text-sm text-muted">Nenhum agendamento.</p>}
            {list.length > 0 && ymd >= today && (
              <p className="text-xs text-muted">Use &quot;Lembrar&quot; para mandar o lembrete pronto no WhatsApp do cliente.</p>
            )}
            {list.map((a) => (
              <div key={a.id} className="flex items-center gap-3 border-b border-line pb-3 last:border-0">
              <Link
                href={`${here}&sel=${a.id}`}
                scroll={false}
                className="flex min-w-0 flex-1 items-center justify-between gap-3"
              >
                <span className="flex min-w-0 flex-col">
                  <b className="truncate text-sm">
                    {minutesToTime(minutesInTz(new Date(a.starts_at), tz))} · {a.client_name}
                  </b>
                  <span className="truncate text-xs text-muted">
                    {(a.services_label ?? a.services?.name)} · {barbers.find((b) => b.id === a.barber_id)?.name}
                  </span>
                </span>
                <StatusPill status={a.status} />
              </Link>
              {a.status === "scheduled" && ymd >= today && (
                <ReminderLink
                  compact
                  phone={a.client_phone}
                  text={reminderText({
                    clientName: a.client_name,
                    shopName: shop.name,
                    ymd,
                    time: minutesToTime(minutesInTz(new Date(a.starts_at), tz)),
                    service: (a.services_label ?? a.services?.name) ?? "",
                    barber: barbers.find((b) => b.id === a.barber_id)?.name ?? "",
                    today,
                  })}
                />
              )}
              </div>
            ))}
          </aside>
      </div>
    </main>
  );
}

function Kpi({ label, value, hot = false }: { label: string; value: string; hot?: boolean }) {
  return (
    <div
      className={`flex flex-col gap-1 rounded-[18px] px-5 py-[18px] ${
        hot ? "bg-brand text-ink" : "border border-line bg-card"
      }`}
    >
      <span className={hot ? "eyebrow" : "text-xs text-muted"}>{label}</span>
      <span className="font-display text-[40px] leading-none">{value}</span>
    </div>
  );
}

function DRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="m-0 text-right text-sm font-semibold">{value}</dd>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

function StatusButton({
  id,
  status,
  ret,
  className,
  children,
  confirm,
}: {
  id: string;
  status: string;
  ret: string;
  className: string;
  children: React.ReactNode;
  confirm?: string;
}) {
  return (
    <form action={setAppointmentStatus} className="flex flex-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="return" value={ret} />
      <SubmitButton className={`${className} w-full`} confirm={confirm}>
        {children}
      </SubmitButton>
    </form>
  );
}
