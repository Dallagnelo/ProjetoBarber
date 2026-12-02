import Link from "next/link";
import { Modal } from "@/components/modal";
import { SubmitButton } from "@/components/submit-button";
import { Alert, StatusPill } from "@/components/ui";
import { getShop, requireStaff } from "@/lib/auth";
import { formatPhone, formatPrice, PAYMENT_METHODS, paymentLabel } from "@/lib/format";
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
import { blockTime, createWalkIn, rescheduleAppointment, setAppointmentStatus, unblockTime } from "./actions";
import { AgendaHeader, ReminderLink, reminderText, WeekView } from "./agenda-parts";
import { clientLabel, DayGrid, DayList } from "./agenda-day";

// dado critico (horarios, estoque, pedidos): nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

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
        <AgendaHeader ymd={ymd} view="semana" canCreate={profile.role === "admin"} canBlock={myBarbers.length > 0} />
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
        .select("id, starts_at, ends_at, status, client_name, client_phone, client_id, notes, price_cents, payment_method, barber_id, services_label, services(name)")
        .gte("starts_at", from)
        .lt("starts_at", to)
        .order("starts_at"),
      supabase.from("time_off").select("id, barber_id, starts_at, ends_at, reason").lt("starts_at", to).gt("ends_at", from),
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

  const selected = list.find((a) => a.id === selId) ?? null;
  const moving = one("remarcar") === "1" && selected?.status === "scheduled";
  const showBlock = one("bloquear") === "1" && barbers.length > 0 && !showNew;
  const block = (offs ?? []).find((o) => o.id === one("bloqueio") && barbers.some((b) => b.id === o.barber_id)) ?? null;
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
      <AgendaHeader ymd={ymd} view="dia" canCreate={profile.role === "admin"} canBlock={barbers.length > 0} />

      {err && !showNew && !selected && !showBlock && <Alert kind="error">{err}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}

      <div className="flex flex-wrap gap-x-9 gap-y-2 border-y border-line py-3.5 text-sm text-muted">
        <Kpi value={String(active.length)} label={active.length === 1 ? "agendamento" : "agendamentos"} hot />
        <Kpi value={formatPrice(revenue)} label="previsto no dia" />
        <Kpi value={String(freeSlots)} label={freeSlots === 1 ? "horário livre" : "horários livres"} />
        <Kpi value={String(cancels)} label={cancels === 1 ? "cancelamento ou falta" : "cancelamentos ou faltas"} />
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section
          aria-label="Agenda por barbeiro"
          className="max-h-[calc(100dvh-120px)] min-w-0 flex-[999_1_560px] overflow-auto rounded-[20px] border border-line bg-ink-2"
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
            <DayGrid
              barbers={barbers}
              hours={dayHours}
              offs={offs ?? []}
              appts={list}
              tz={tz}
              from={from}
              to={to}
              dayStart={dayStart}
              dayEnd={dayEnd}
              nowMin={ymd === today ? minutesInTz(new Date(), tz) : null}
              selId={selId}
              here={here}
            />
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
        {showBlock && (
          <Modal title="BLOQUEAR HORÁRIO" eyebrow="ALMOÇO, COMPROMISSO..." closeHref={here} error={err}>
            <p className="m-0 text-sm text-muted">
              Clientes não conseguem agendar nesse intervalo. Quem já está marcado continua na agenda.
            </p>
            <form action={blockTime} className="flex flex-col gap-3">
              <input type="hidden" name="date" value={ymd} />
              {profile.role === "admin" ? (
                <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
                  <legend className="mb-1.5 text-[13px] font-semibold text-muted">Barbeiro</legend>
                  <div className="flex flex-wrap gap-2">
                    {barbers.map((b, i) => (
                      <label
                        key={b.id}
                        className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-[13px] font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-ink"
                      >
                        <input type="checkbox" name="barber_id" value={b.id} defaultChecked={i === 0} className="sr-only" />
                        {b.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : (
                <p className="m-0 text-sm">Na sua agenda ({barbers[0]?.name}).</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Das">
                  <input name="start_time" type="time" required step={300} defaultValue="12:00" className="field" />
                </Field>
                <Field label="Até">
                  <input name="end_time" type="time" required step={300} defaultValue="13:00" className="field" />
                </Field>
              </div>
              <Field label="Motivo (opcional)">
                <input name="reason" maxLength={80} list="motivos" placeholder="Almoço" className="field" />
                <datalist id="motivos">
                  <option value="Almoço" />
                  <option value="Compromisso" />
                  <option value="Médico" />
                  <option value="Curso" />
                </datalist>
              </Field>
              <SubmitButton className="btn-primary-sm mt-1" pendingText="Bloqueando...">
                Bloquear
              </SubmitButton>
            </form>
          </Modal>
        )}
        {block && !showNew && !selected && (
          <Modal title="HORÁRIO BLOQUEADO" eyebrow={barbers.find((b) => b.id === block.barber_id)?.name ?? ""} closeHref={here} error={err}>
            <p className="m-0 text-sm">
              {block.reason || "Folga"} ·{" "}
              {new Date(block.starts_at) <= new Date(from) ? "dia todo" : minutesToTime(minutesInTz(new Date(block.starts_at), tz))}
              {new Date(block.starts_at) <= new Date(from) && new Date(block.ends_at) >= new Date(to)
                ? ""
                : ` até ${new Date(block.ends_at) >= new Date(to) ? "o fim do dia" : minutesToTime(minutesInTz(new Date(block.ends_at), tz))}`}
            </p>
            {new Date(block.ends_at).getTime() - new Date(block.starts_at).getTime() > 24 * 3600000 && (
              <p className="m-0 text-[13px] text-muted">É uma folga de vários dias. Desbloquear libera todos eles.</p>
            )}
            <form action={unblockTime}>
              <input type="hidden" name="id" value={block.id} />
              <input type="hidden" name="return" value={here} />
              <SubmitButton className="btn-primary-sm w-full" pendingText="Liberando..." confirm="Liberar este horário para agendamentos?">
                Desbloquear
              </SubmitButton>
            </form>
          </Modal>
        )}
        {!showNew && selected && moving && (
          <Modal
            title="REMARCAR"
            eyebrow={clientLabel(selected).toUpperCase()}
            closeHref={`${here}&sel=${selected.id}`}
            error={err}
          >
            <p className="m-0 text-sm text-muted">
              Hoje: {minutesToTime(minutesInTz(new Date(selected.starts_at), tz))} com {selBarber?.name ?? ""}.{" "}
              {selected.client_id ? "O cliente recebe um aviso no app com o novo horário." : "Avise o cliente pelo WhatsApp depois."}
            </p>
            <form action={rescheduleAppointment} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={selected.id} />
              <input type="hidden" name="return" value={here} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Dia">
                  <input name="date" type="date" required defaultValue={ymd} className="field" />
                </Field>
                <Field label="Horário">
                  <input
                    name="time"
                    type="time"
                    required
                    step={300}
                    defaultValue={minutesToTime(minutesInTz(new Date(selected.starts_at), tz))}
                    className="field"
                  />
                </Field>
              </div>
              {profile.role === "admin" && (
                <Field label="Barbeiro">
                  <select name="barber_id" defaultValue={selected.barber_id} className="field">
                    {barbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <SubmitButton className="btn-primary-sm mt-1" pendingText="Remarcando...">
                Salvar novo horário
              </SubmitButton>
              <Link href={`${here}&sel=${selected.id}`} scroll={false} className="btn-ghost">
                Voltar
              </Link>
            </form>
          </Modal>
        )}
        {!showNew && selected && !moving && (
          <Modal
            title={clientLabel(selected).toUpperCase()}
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
              {selected.status === "completed" && (
                <div className="flex justify-between border-t border-line py-3">
                  <dt className="text-sm text-muted">Pagamento</dt>
                  <dd className={`m-0 text-sm font-semibold ${selected.payment_method ? "" : "text-bad"}`}>
                    {paymentLabel(selected.payment_method)}
                  </dd>
                </div>
              )}
            </dl>
            {selected.notes && (
              <div className="rounded-xl bg-ink p-3 text-[13px] leading-normal text-[#CFC7B8]">“{selected.notes}”</div>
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
                  <PaymentForm
                    id={selected.id}
                    ret={here}
                    priceCents={selected.price_cents}
                    method={null}
                    label="Marcar como atendido"
                  />
                  <Link
                    href={`${here}&sel=${selected.id}&remarcar=1`}
                    scroll={false}
                    className="btn-ghost"
                  >
                    Remarcar
                  </Link>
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
                <>
                  {selected.status === "completed" && (
                    <details className="group rounded-xl border border-line px-3.5 py-2.5" open={!selected.payment_method}>
                      <summary className="cursor-pointer text-sm font-semibold text-brand">
                        {selected.payment_method ? "Corrigir pagamento" : "Informar forma de pagamento"}
                      </summary>
                      <div className="mt-3">
                        <PaymentForm
                          id={selected.id}
                          ret={here}
                          priceCents={selected.price_cents}
                          method={selected.payment_method}
                          label="Salvar pagamento"
                        />
                      </div>
                    </details>
                  )}
                  <StatusButton id={selected.id} status="scheduled" ret={here} className="btn-ghost">
                    Voltar para confirmado
                  </StatusButton>
                </>
              )}
            </div>
          </Modal>
        )}
        <DayList
          appts={list}
          barbers={barbers}
          tz={tz}
          ymd={ymd}
          today={today}
          here={here}
          shopName={shop.name}
        />
      </div>
    </main>
  );
}

function Kpi({ label, value, hot = false }: { label: string; value: string; hot?: boolean }) {
  return (
    <span>
      <b className={`mr-1.5 font-bold ${hot ? "text-brand" : "text-bone"}`}>{value}</b>
      {label}
    </span>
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

function PaymentForm({
  id,
  ret,
  priceCents,
  method,
  label,
}: {
  id: string;
  ret: string;
  priceCents: number;
  method: string | null;
  label: string;
}) {
  return (
    <form action={setAppointmentStatus} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value="completed" />
      <input type="hidden" name="return" value={ret} />
      <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
        <legend className="mb-1.5 text-[13px] font-semibold text-muted">Como o cliente pagou?</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {PAYMENT_METHODS.map(([key, name]) => (
            <label
              key={key}
              className="flex h-10 cursor-pointer items-center justify-center rounded-xl border border-line text-[13px] font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-ink"
            >
              <input type="radio" name="payment_method" value={key} required defaultChecked={method === key} className="sr-only" />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-semibold text-muted">Valor cobrado (R$)</span>
        <input
          name="price"
          inputMode="decimal"
          defaultValue={(priceCents / 100).toFixed(2).replace(".", ",")}
          className="field h-10 w-28 py-0 text-right"
        />
      </label>
      <SubmitButton className="btn-primary-sm w-full">{label}</SubmitButton>
    </form>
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
