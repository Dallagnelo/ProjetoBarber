import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Avatar, ServiceThumb } from "@/components/ui";
import { ImageInput } from "../produtos/image-input";
import { Modal } from "@/components/modal";
import { PlusIcon } from "@/components/icons";
import { getShop, requireAdmin } from "@/lib/auth";
import { formatDuration, formatPrice } from "@/lib/format";
import { formatTime, longDate, timeToMinutes, WEEKDAY_LONG, ymdInTz } from "@/lib/time";
import {
  addTimeOff,
  deleteTimeOff,
  saveBarber,
  saveService,
  saveShop,
  saveWorkingHours,
  setRole,
} from "../actions";

const TABS = [
  ["servicos", "Serviços"],
  ["barbeiros", "Barbeiros"],
  ["horarios", "Horários"],
  ["folgas", "Folgas"],
  ["barbearia", "Barbearia"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function CadastrosPage({ searchParams }: PageProps<"/admin/cadastros">) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const tab: Tab = (TABS.find(([k]) => k === one("aba"))?.[0] ?? "servicos") as Tab;
  const [{ supabase, userId }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const tz = shop.timezone;

  const [{ data: services }, { data: barbers }, { data: links }, { data: hours }, { data: offs }, { data: people }] =
    await Promise.all([
      supabase.from("services").select("*").order("sort_order").order("name"),
      supabase.from("barbers").select("*").order("name"),
      supabase.from("barber_services").select("barber_id, service_id"),
      supabase.from("working_hours").select("*").order("weekday").order("start_time"),
      supabase
        .from("time_off")
        .select("id, barber_id, starts_at, ends_at, reason")
        .gte("ends_at", new Date().toISOString())
        .order("starts_at"),
      supabase.from("profiles").select("id, full_name, role").order("full_name"),
    ]);

  const editId = one("editar");
  const isNew = one("novo") === "1";
  const err = one("erro");
  const ok = one("ok");

  const newLabel: Partial<Record<Tab, string>> = {
    servicos: "Novo serviço",
    barbeiros: "Novo barbeiro",
    folgas: "Nova folga",
  };
  const modalOpen = isNew || !!editId;

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-display m-0 text-5xl leading-none">CADASTROS</h1>
        </div>
        {newLabel[tab] && (
          <Link href={`/admin/cadastros?aba=${tab}&novo=1`} scroll={false} className="btn-primary-sm">
            <PlusIcon size={18} />
            {newLabel[tab]}
          </Link>
        )}
      </header>

      <div role="tablist" className="flex max-w-full gap-1 self-start overflow-x-auto rounded-xl bg-card p-1">
        {TABS.map(([key, label]) => (
          <Link
            key={key}
            role="tab"
            aria-selected={tab === key}
            href={`/admin/cadastros?aba=${key}`}
            className={`flex h-9 shrink-0 items-center rounded-[9px] px-3.5 text-[13px] ${
              tab === key ? "bg-brand font-bold text-ink" : "font-semibold text-muted"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {err && !modalOpen && <Alert kind="error">{err}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}

      {tab === "servicos" && (
        <div className="flex flex-wrap items-start gap-5">
          <section className="card min-w-0 flex-1 overflow-x-auto rounded-[20px]">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-5 py-3 font-semibold">Serviço</th>
                  <th className="px-3 py-3 font-semibold">Duração</th>
                  <th className="px-3 py-3 font-semibold">Preço</th>
                  <th className="px-3 py-3 font-semibold">Barbeiros</th>
                  <th className="px-3 py-3 font-semibold">Ativo</th>
                  <th className="px-5 py-3">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {!services?.length && (
                  <tr>
                    <td colSpan={6} className="px-5 py-4 text-muted">
                      Nenhum serviço ainda. Comece por &quot;Novo serviço&quot;.
                    </td>
                  </tr>
                )}
                {services?.map((s) => {
                  const who = (barbers ?? []).filter((b) => {
                    const own = (links ?? []).filter((l) => l.barber_id === b.id);
                    return b.active && (own.length === 0 || own.some((l) => l.service_id === s.id));
                  });
                  return (
                    <tr key={s.id} className="border-t border-line">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <ServiceThumb src={s.photo_url} size={40} />
                          <div className="min-w-0">
                            <b>{s.name}</b>
                            {s.description && <div className="text-xs text-muted">{s.description}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">{formatDuration(s.duration_minutes)}</td>
                      <td className="px-3 py-3.5 font-semibold">{formatPrice(s.price_cents)}</td>
                      <td className="px-3 py-3.5 text-muted">
                        {who.length === (barbers ?? []).filter((b) => b.active).length ? "Todos" : who.map((b) => b.name).join(", ") || "Nenhum"}
                      </td>
                      <td className="px-3 py-3.5">
                        <span
                          role="img"
                          aria-label={s.active ? "Ativo" : "Inativo"}
                          className={`inline-block h-2.5 w-2.5 rounded-full ${s.active ? "bg-ok" : "bg-faint"}`}
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link href={`/admin/cadastros?aba=servicos&editar=${s.id}`} scroll={false} className="font-semibold text-brand">
                          Editar
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          {modalOpen && <ServiceForm service={services?.find((s) => s.id === editId) ?? null} error={err} />}
        </div>
      )}

      {tab === "barbeiros" && (
        <div className="flex flex-wrap items-start gap-5">
          <section className="flex min-w-0 flex-1 flex-col gap-3">
            {!barbers?.length && <p className="card p-5 text-muted">Nenhum barbeiro ainda.</p>}
            {barbers?.map((b) => {
              const own = (links ?? []).filter((l) => l.barber_id === b.id);
              const account = people?.find((p) => p.id === b.profile_id);
              return (
                <div key={b.id} className="card flex items-center gap-3.5 p-4">
                  <Avatar name={b.name} active={b.active} src={b.photo_url} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b>
                      {b.name}
                      {!b.active && <span className="ml-2 text-xs font-semibold text-faint">inativo</span>}
                    </b>
                    <span className="truncate text-[13px] text-muted">
                      {own.length
                        ? own.map((l) => services?.find((s) => s.id === l.service_id)?.name).filter(Boolean).join(", ")
                        : "Faz todos os serviços"}
                    </span>
                    <span className="text-xs text-faint">
                      {account ? `Conta: ${account.full_name || "sem nome"}` : "Sem conta ligada"}
                    </span>
                  </div>
                  <Link href={`/admin/cadastros?aba=barbeiros&editar=${b.id}`} scroll={false} className="font-semibold text-brand">
                    Editar
                  </Link>
                </div>
              );
            })}
            <AccessCard people={people ?? []} barbers={barbers ?? []} userId={userId} />
          </section>
          {(isNew || editId) && (
            <BarberForm
              barber={barbers?.find((b) => b.id === editId) ?? null}
              services={services ?? []}
              selected={(links ?? []).filter((l) => l.barber_id === editId).map((l) => l.service_id)}
              people={(people ?? []).filter(
                (p) => !barbers?.some((b) => b.profile_id === p.id && b.id !== editId),
              )}
              error={err}
            />
          )}
        </div>
      )}

      {tab === "horarios" && (
        <HoursList barbers={barbers ?? []} hours={hours ?? []} editId={editId ?? null} error={err} />
      )}

      {tab === "folgas" && (
        <div className="flex flex-wrap items-start gap-5">
          <section className="card flex min-w-0 flex-1 flex-col gap-3 rounded-[20px] p-5">
            <b className="text-[15px]">Próximas folgas</b>
            {!offs?.length && <p className="text-sm text-muted">Nenhuma folga marcada.</p>}
            {offs?.map((o) => {
              const b = barbers?.find((x) => x.id === o.barber_id);
              const s = new Date(o.starts_at);
              const e = new Date(o.ends_at);
              const sd = ymdInTz(s, tz);
              const ed = ymdInTz(new Date(e.getTime() - 1), tz);
              const fullDay = formatTime(s, tz) === "00:00" && formatTime(e, tz) === "00:00";
              return (
                <div key={o.id} className="flex items-center gap-3 border-t border-line pt-3 first:border-0 first:pt-0">
                  <Avatar name={b?.name ?? "?"} size={40} src={b?.photo_url} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <b className="text-sm">{b?.name}</b>
                    <span className="text-[13px] text-muted">
                      {sd === ed ? longDate(sd) : `${longDate(sd)} a ${longDate(ed)}`}
                      {!fullDay && ` · ${formatTime(s, tz)} às ${formatTime(e, tz)}`}
                      {o.reason && ` · ${o.reason}`}
                    </span>
                  </div>
                  <form action={deleteTimeOff}>
                    <input type="hidden" name="id" value={o.id} />
                    <SubmitButton className="text-[13px] font-semibold text-bad" pendingText="Removendo..." confirm="Remover esta folga?">Remover</SubmitButton>
                  </form>
                </div>
              );
            })}
          </section>
          {isNew && (
            <Modal title="NOVA FOLGA" eyebrow="FOLGAS E FERIADOS" closeHref="/admin/cadastros?aba=folgas" error={err}>
              <form action={addTimeOff} className="flex flex-col gap-3">
              <Field label="Quem">
                <select name="barber_id" className="field">
                  <option value="todos">Barbearia toda</option>
                  {barbers?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="De">
                  <input type="date" name="from" required className="field" />
                </Field>
                <Field label="Até">
                  <input type="date" name="to" className="field" />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Das (opcional)">
                  <input type="time" name="start_time" className="field" />
                </Field>
                <Field label="Às (opcional)">
                  <input type="time" name="end_time" className="field" />
                </Field>
              </div>
              <Field label="Motivo">
                <input name="reason" placeholder="Férias, feriado, consulta..." className="field" />
              </Field>
              <p className="text-xs text-muted">Sem horário, a folga vale o dia inteiro.</p>
              <SubmitButton className="btn-primary-sm">Salvar folga</SubmitButton>
            </form>
            </Modal>
          )}
        </div>
      )}

      {tab === "barbearia" && (
        <section className="card flex max-w-xl flex-col gap-4 rounded-[20px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="eyebrow text-brass">DADOS DA BARBEARIA</span>
              <b className="text-xl">{shop.name}</b>
            </div>
            <Link href="/admin/cadastros?aba=barbearia&editar=1" scroll={false} className="btn-primary-sm">
              Editar
            </Link>
          </div>
          <dl className="m-0 flex flex-col text-sm">
            {(
              [
                ["Telefone / WhatsApp", shop.phone || "Não informado"],
                ["Endereço", shop.address || "Não informado"],
                ["Intervalo entre horários", `${shop.slot_interval_minutes} min`],
                ["Cancelar até", `${shop.min_cancel_hours}h antes`],
                ["Agenda aberta", `${shop.max_days_ahead} dias`],
                ["Pausar agendamento online após", shop.max_no_shows ? `${shop.max_no_shows} faltas` : "Desligado"],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-t border-line py-3">
                <dt className="text-muted">{k}</dt>
                <dd className="m-0 text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {editId && (
            <Modal title="DADOS DA BARBEARIA" eyebrow="CONFIGURAÇÃO" closeHref="/admin/cadastros?aba=barbearia" error={err}>
              <form action={saveShop} className="flex flex-col gap-3">
            <Field label="Nome da barbearia">
              <input name="name" defaultValue={shop.name} required className="field" />
            </Field>
            <Field label="Telefone / WhatsApp">
              <input name="phone" defaultValue={shop.phone ?? ""} className="field" />
            </Field>
            <Field label="Endereço">
              <input name="address" defaultValue={shop.address ?? ""} className="field" />
            </Field>
            <b className="mt-2 text-[15px]">Regras de agendamento</b>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Intervalo entre horários (min)">
                <input
                  name="slot_interval_minutes"
                  type="number"
                  min={5}
                  max={120}
                  defaultValue={shop.slot_interval_minutes}
                  className="field"
                />
              </Field>
              <Field label="Cancelar até (horas antes)">
                <input
                  name="min_cancel_hours"
                  type="number"
                  min={0}
                  defaultValue={shop.min_cancel_hours}
                  className="field"
                />
              </Field>
              <Field label="Agenda aberta (dias)">
                <input
                  name="max_days_ahead"
                  type="number"
                  min={1}
                  max={365}
                  defaultValue={shop.max_days_ahead}
                  className="field"
                />
              </Field>
              <Field label="Pausar online após X faltas (0 = nunca)">
                <input
                  name="max_no_shows"
                  type="number"
                  min={0}
                  max={20}
                  defaultValue={shop.max_no_shows}
                  className="field"
                />
              </Field>
            </div>
            <SubmitButton className="btn-primary-sm self-start">Salvar</SubmitButton>
          </form>
            </Modal>
          )}
        </section>
      )}
    </main>
  );
}

function PhotoField({ current }: { current: string | null }) {
  return (
    <div className="flex flex-col gap-2">
      <ImageInput current={current} />
      {current && (
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="remove_image" className="h-4 w-4 accent-[#FFC700]" />
          Remover foto atual
        </label>
      )}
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

function Panel({
  title,
  closeHref,
  error,
  children,
}: {
  title: string;
  closeHref: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <Modal title={title} closeHref={closeHref} error={error}>
      {children}
    </Modal>
  );
}

function ServiceForm({
  service,
  error,
}: {
  error?: string;
  service: {
    id: string;
    name: string;
    description: string | null;
    duration_minutes: number;
    price_cents: number;
    sort_order: number;
    active: boolean;
    photo_url: string | null;
  } | null;
}) {
  return (
    <Panel title={service ? "EDITAR SERVIÇO" : "NOVO SERVIÇO"} closeHref="/admin/cadastros?aba=servicos" error={error}>
      <form action={saveService} className="flex flex-col gap-3">
        {service && <input type="hidden" name="id" value={service.id} />}
        <PhotoField current={service?.photo_url ?? null} />
        <Field label="Nome">
          <input name="name" defaultValue={service?.name} required className="field" />
        </Field>
        <Field label="Descrição curta">
          <input name="description" defaultValue={service?.description ?? ""} placeholder="Tesoura ou máquina" className="field" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Preço (R$)">
            <input
              name="price"
              inputMode="decimal"
              defaultValue={service ? (service.price_cents / 100).toFixed(2).replace(".", ",") : ""}
              placeholder="45,00"
              required
              className="field"
            />
          </Field>
          <Field label="Duração (min)">
            <input
              name="duration"
              type="number"
              min={5}
              max={480}
              step={5}
              defaultValue={service?.duration_minutes ?? 30}
              required
              className="field"
            />
          </Field>
        </div>
        <Field label="Ordem na lista">
          <input name="sort_order" type="number" defaultValue={service?.sort_order ?? 0} className="field" />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={service?.active ?? true} className="h-4 w-4 accent-[#FFC700]" />
          Ativo (aparece para os clientes)
        </label>
        <SubmitButton className="btn-primary-sm">Salvar serviço</SubmitButton>
      </form>
    </Panel>
  );
}

function BarberForm({
  barber,
  services,
  selected,
  people,
  error,
}: {
  error?: string;
  barber: {
    id: string;
    name: string;
    bio: string | null;
    active: boolean;
    profile_id: string | null;
    photo_url: string | null;
  } | null;
  services: { id: string; name: string }[];
  selected: string[];
  people: { id: string; full_name: string; role: string }[];
}) {
  return (
    <Panel title={barber ? "EDITAR BARBEIRO" : "NOVO BARBEIRO"} closeHref="/admin/cadastros?aba=barbeiros" error={error}>
      <form action={saveBarber} className="flex flex-col gap-3">
        {barber && <input type="hidden" name="id" value={barber.id} />}
        <PhotoField current={barber?.photo_url ?? null} />
        <Field label="Nome">
          <input name="name" defaultValue={barber?.name} required className="field" />
        </Field>
        <Field label="Especialidade">
          <input name="bio" defaultValue={barber?.bio ?? ""} placeholder="Degradê e barba" className="field" />
        </Field>
        <Field label="Conta no app (para ver a própria agenda)">
          <select name="profile_id" defaultValue={barber?.profile_id ?? ""} className="field">
            <option value="">Nenhuma</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name || "Sem nome"}
                {p.role === "admin" ? " (admin)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-[13px] font-semibold text-muted">Serviços que faz (nenhum = todos)</legend>
          {services.map((s) => (
            <label key={s.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="services"
                value={s.id}
                defaultChecked={selected.includes(s.id)}
                className="h-4 w-4 accent-[#FFC700]"
              />
              {s.name}
            </label>
          ))}
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={barber?.active ?? true} className="h-4 w-4 accent-[#FFC700]" />
          Ativo (aparece para os clientes)
        </label>
        <SubmitButton className="btn-primary-sm">Salvar barbeiro</SubmitButton>
        {!barber && (
          <p className="text-xs text-muted">Depois de salvar, cadastre o horário de trabalho na aba Horários.</p>
        )}
      </form>
    </Panel>
  );
}

function HoursList({
  barbers,
  hours,
  editId,
  error,
}: {
  barbers: { id: string; name: string; active: boolean; photo_url: string | null }[];
  hours: { barber_id: string; weekday: number; start_time: string; end_time: string }[];
  editId: string | null;
  error?: string;
}) {
  if (!barbers.length) {
    return <p className="card p-5 text-muted">Cadastre um barbeiro primeiro.</p>;
  }
  const editing = barbers.find((b) => b.id === editId);
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {barbers.map((b) => {
        const mine = hours.filter((h) => h.barber_id === b.id);
        return (
          <section key={b.id} className="card flex flex-col gap-3 rounded-[20px] p-5">
            <div className="flex items-center gap-3">
              <Avatar name={b.name} size={40} active={b.active} src={b.photo_url} />
              <b className="flex-1 text-[15px]">{b.name}</b>
              <Link
                href={`/admin/cadastros?aba=horarios&editar=${b.id}`}
                scroll={false}
                className="text-[13px] font-semibold text-brand"
              >
                Editar
              </Link>
            </div>
            {mine.length ? (
              summarizeHours(mine).map((h) => (
                <div key={h.d} className="flex justify-between gap-3 text-sm">
                  <span className="text-muted">{h.d}</span>
                  <b className="text-right">{h.t}</b>
                </div>
              ))
            ) : (
              <p className="text-sm text-brand">Sem horário cadastrado. Clientes ainda não conseguem agendar com ele.</p>
            )}
          </section>
        );
      })}
      {editing && (
        <Modal
          title={editing.name.toUpperCase()}
          eyebrow="HORÁRIO DE TRABALHO"
          closeHref="/admin/cadastros?aba=horarios"
          error={error}
          size="lg"
        >
          <HoursEditor hours={hours} barberId={editing.id} />
        </Modal>
      )}
    </div>
  );
}

function HoursEditor({
  hours,
  barberId,
}: {
  hours: { barber_id: string; weekday: number; start_time: string; end_time: string }[];
  barberId: string;
}) {
  const mine = hours.filter((h) => h.barber_id === barberId);
  const hasAny = mine.length > 0;
  const t = (v: string) => v.slice(0, 5);
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <>
      <form action={saveWorkingHours} className="flex flex-col gap-1" key={barberId}>
        <input type="hidden" name="barber_id" value={barberId} />
        <div className="hidden grid-cols-[140px_1fr_1fr] gap-3 pb-2 text-xs font-semibold text-muted sm:grid">
          <span>Dia</span>
          <span>Período 1</span>
          <span>Período 2 (após o almoço)</span>
        </div>
        {order.map((wd) => {
          const ranges = mine
            .filter((h) => h.weekday === wd)
            .sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));
          // padrao sugerido: seg a sab 09-12 e 13-19
          const on = hasAny ? ranges.length > 0 : wd !== 0;
          const r1 = ranges[0] ?? (hasAny ? null : { start_time: "09:00", end_time: "12:00" });
          const r2 = ranges[1] ?? (hasAny ? null : { start_time: "13:00", end_time: "19:00" });
          return (
            <div key={wd} className="grid grid-cols-1 items-center gap-2 border-t border-line py-3 sm:grid-cols-[120px_minmax(0,1fr)_minmax(0,1fr)] sm:gap-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" name={`on_${wd}`} defaultChecked={on} className="h-4 w-4 accent-[#FFC700]" />
                {WEEKDAY_LONG[wd]}
              </label>
              <div className="flex items-center gap-2">
                <input type="time" name={`s1_${wd}`} defaultValue={r1 ? t(r1.start_time) : ""} aria-label={`${WEEKDAY_LONG[wd]} início`} className="field min-w-0 px-2.5 py-2" />
                <span className="text-muted">às</span>
                <input type="time" name={`e1_${wd}`} defaultValue={r1 ? t(r1.end_time) : ""} aria-label={`${WEEKDAY_LONG[wd]} fim`} className="field min-w-0 px-2.5 py-2" />
              </div>
              <div className="flex items-center gap-2">
                <input type="time" name={`s2_${wd}`} defaultValue={r2 ? t(r2.start_time) : ""} aria-label={`${WEEKDAY_LONG[wd]} início do segundo período`} className="field min-w-0 px-2.5 py-2" />
                <span className="text-muted">às</span>
                <input type="time" name={`e2_${wd}`} defaultValue={r2 ? t(r2.end_time) : ""} aria-label={`${WEEKDAY_LONG[wd]} fim do segundo período`} className="field min-w-0 px-2.5 py-2" />
              </div>
            </div>
          );
        })}
        {!hasAny && (
          <p className="pt-2 text-[13px] text-brand">
            Este barbeiro ainda não tem horário salvo. Sugerimos segunda a sábado, 9h às 12h e 13h às 19h.
          </p>
        )}
        <label className="flex items-center gap-2 pt-3 text-sm">
          <input type="checkbox" name="all" className="h-4 w-4 accent-[#FFC700]" />
          Aplicar este horário a todos os barbeiros
        </label>
        <SubmitButton className="btn-primary-sm mt-3">Salvar horários</SubmitButton>
      </form>
    </>
  );
}

/** Resume o expediente da barbearia: "Segunda a sexta 09:00 às 19:00" */
function summarizeHours(hours: { weekday: number; start_time: string; end_time: string }[]) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const per = order.map((wd) => {
    const r = hours.filter((h) => h.weekday === wd);
    if (!r.length) return { wd, t: "Fechado" };
    const start = r.map((h) => h.start_time.slice(0, 5)).sort()[0];
    const end = r.map((h) => h.end_time.slice(0, 5)).sort().at(-1)!;
    return { wd, t: `${start} às ${end}` };
  });
  const out: { d: string; t: string }[] = [];
  let i = 0;
  while (i < per.length) {
    let j = i;
    while (j + 1 < per.length && per[j + 1].t === per[i].t) j++;
    const a = WEEKDAY_LONG[per[i].wd];
    const b = WEEKDAY_LONG[per[j].wd];
    out.push({ d: i === j ? a : `${a} a ${b.toLowerCase()}`, t: per[i].t });
    i = j + 1;
  }
  return hours.length ? out : [{ d: "Ainda não definido", t: "—" }];
}

/** Quem entra no painel: barbeiro vê a própria agenda, admin vê tudo */
function AccessCard({
  people,
  barbers,
  userId,
}: {
  people: { id: string; full_name: string; role: string }[];
  barbers: { name: string; profile_id: string | null }[];
  userId: string;
}) {
  const staff = people.filter((p) => p.role !== "client");
  const clients = people.filter((p) => p.role === "client");
  return (
    <section className="card mt-3 flex flex-col gap-3 rounded-[20px] p-5">
      <div className="flex flex-col gap-1">
        <b className="text-[15px]">Quem acessa o painel</b>
        <span className="text-[13px] text-muted">
          Barbeiro vê só a própria agenda. Admin vê tudo, inclusive faturamento e caixa.
        </span>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {staff.map((p) => {
          const asBarber = barbers.find((b) => b.profile_id === p.id);
          const me = p.id === userId;
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-0">
              <Avatar name={p.full_name || "?"} size={36} />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-sm">
                  {p.full_name || "Sem nome"}
                  {me ? " (você)" : ""}
                </b>
                <span className="truncate text-xs text-muted">
                  {asBarber ? `Ligado ao barbeiro ${asBarber.name}` : "Não aparece como barbeiro no agendamento"}
                </span>
              </span>
              {me ? (
                <span className="text-[13px] font-semibold text-muted">Admin</span>
              ) : (
                <form action={setRole} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <select name="role" defaultValue={p.role} aria-label={`Acesso de ${p.full_name}`} className="field h-9 w-36 py-0">
                    <option value="barber">Barbeiro</option>
                    <option value="admin">Admin</option>
                    <option value="client">Sem acesso</option>
                  </select>
                  <SubmitButton className="text-[13px] font-semibold text-brand" pendingText="...">
                    Salvar
                  </SubmitButton>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {clients.length > 0 && (
        <form action={setRole} className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <label className="flex min-w-48 flex-1 flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-muted">Dar acesso a alguém com conta no app</span>
            <select name="id" required defaultValue="" className="field">
              <option value="" disabled>
                Escolha a pessoa
              </option>
              {clients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name || "Sem nome"}
                </option>
              ))}
            </select>
          </label>
          <select name="role" defaultValue="barber" aria-label="Tipo de acesso" className="field w-36">
            <option value="barber">Barbeiro</option>
            <option value="admin">Admin</option>
          </select>
          <SubmitButton className="btn-primary-sm" pendingText="Salvando...">
            Dar acesso
          </SubmitButton>
        </form>
      )}
    </section>
  );
}
