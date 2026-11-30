import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Suspense } from "react";
import { Alert, StatusPill, Ticket } from "@/components/ui";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { CalendarIcon, NextIcon, RepeatIcon } from "@/components/icons";
import { getShop, requireUser } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { WEEKDAY_LONG, dayLabel, dayNumber, formatTime, monthShort, nowMs, weekday, ymdInTz } from "@/lib/time";
import { cancelAppointment, removeWaitlist } from "./actions";
import { ReviewForm } from "./review-form";
import { PageSkeleton } from "@/components/skeleton";

// dado critico (horarios, estoque, pedidos): nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

export default function MeusAgendamentosPage({
  searchParams,
}: PageProps<"/meus-agendamentos">) {
  return (
    <MobileShell active="agenda" size="medium">
      <Suspense
        fallback={
          <PageSkeleton />
        }
      >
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

async function Content({
  searchParams,
}: Pick<PageProps<"/meus-agendamentos">, "searchParams">) {
  const params = await searchParams;
  const avaliar = typeof params.avaliar === "string" ? params.avaliar : null;
  const tab = params.aba === "historico" || avaliar ? "historico" : "proximos";
  const ok = typeof params.ok === "string" ? OK_MSG[params.ok] : undefined;
  const erro = typeof params.erro === "string" ? params.erro : undefined;

  const [{ supabase, userId }, shop] = await Promise.all([requireUser("/meus-agendamentos"), getShop()]);
  const tz = shop.timezone;
  const nowIso = new Date().toISOString();

  const base = supabase
    .from("appointments")
    .select(
      "id, starts_at, status, price_cents, service_id, barber_id, services_label, services(name), barbers(name), reviews(rating)",
    )
    .eq("client_id", userId);

  const [{ data: list }, { data: last }, { data: waiting }] = await Promise.all([
    tab === "proximos"
      ? base.eq("status", "scheduled").gte("starts_at", nowIso).order("starts_at")
      : base
          .or(`status.neq.scheduled,starts_at.lt.${nowIso}`)
          .order("starts_at", { ascending: false })
          .limit(30),
    supabase
      .from("appointments")
      .select("service_id, extra_service_ids, barber_id, services_label, services(name), barbers(name)")
      .eq("client_id", userId)
      .in("status", ["completed", "scheduled"])
      .order("starts_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("waitlist")
      .select("id, day, barbers(name)")
      .eq("client_id", userId)
      .is("notified_at", null)
      .gte("day", ymdInTz(new Date(), tz))
      .order("day"),
  ]);

  const cancelLimit = nowMs() + shop.min_cancel_hours * 3600000;

  const todayYmd = ymdInTz(new Date(), tz);

  return (
    <main className="flex flex-1 flex-col gap-[18px] px-5 pb-6 pt-5 lg:pt-4">
      <h1 className="sr-only">Meus horários</h1>
      <div className="flex items-center gap-6 border-b border-line">
        <div role="tablist" aria-label="Meus horários" className="flex flex-1 gap-6">
          {(
            [
              ["proximos", "Próximos"],
              ["historico", "Histórico"],
            ] as const
          ).map(([key, label]) => (
            <Link
              key={key}
              role="tab"
              aria-selected={tab === key}
              href={`/meus-agendamentos${key === "historico" ? "?aba=historico" : ""}`}
              className="tab"
            >
              {label}
            </Link>
          ))}
        </div>
        <NotificationBell className="mb-2 lg:hidden" />
      </div>

      {ok && <Alert kind="ok">{ok}</Alert>}
      {erro && <Alert kind="error">{erro}</Alert>}

      {!list?.length && (
        <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card text-brass">
            <CalendarIcon size={28} />
          </span>
          <b className="text-[17px]">
            {tab === "proximos" ? "Nenhum horário marcado" : "Nenhum atendimento ainda"}
          </b>
          <p className="m-0 max-w-[260px] text-sm text-muted">
            {tab === "proximos"
              ? "Escolha o serviço, o barbeiro e o horário em menos de um minuto."
              : "Depois do seu primeiro corte, ele aparece aqui para você avaliar e repetir."}
          </p>
          <Link href="/agendar" className="btn-primary-sm mt-1 px-6">
            Agendar horário
          </Link>
        </div>
      )}

      <div className="grid gap-x-6 gap-y-3 empty:hidden lg:grid-cols-2">
        {list?.map((a, i) => {
          const start = new Date(a.starts_at);
          const ymd = ymdInTz(start, tz);
          const canChange = a.status === "scheduled" && start.getTime() > cancelLimit;
          const hero = tab === "proximos" && i === 0;
          const sectionTitle =
            tab === "proximos" && i === 0 ? "Seu próximo corte" : tab === "proximos" && i === 1 ? "Depois" : null;
          return (
            <article key={a.id} className="flex flex-col gap-3">
              {sectionTitle && <h2 className={`section-title ${i === 1 ? "mt-5" : "mt-1"}`}>{sectionTitle}</h2>}
              <Ticket ymd={ymd} top={dayLabel(ymd, todayYmd)} month={monthShort(ymd)} hero={hero}>
                <div className="flex items-center justify-between gap-3">
                  <span className={`font-display text-[40px] leading-[0.9] ${hero ? "text-brand" : ""}`}>
                    {formatTime(start, tz)}
                  </span>
                  {a.status === "scheduled" ? (
                    <span className="flex items-center gap-1.5 text-xs font-bold text-ok">
                      <span className="h-[7px] w-[7px] rounded-full bg-ok" />
                      Confirmado
                    </span>
                  ) : (
                    <StatusPill status={a.status} />
                  )}
                </div>
                <b className="mt-2 block truncate text-[17px]">{a.services_label ?? a.services?.name}</b>
                <span className="mt-1 block text-[13px] text-muted">
                  com <b className="font-semibold text-bone">{a.barbers?.name}</b>
                </span>
                <div className="mt-3 flex items-baseline justify-between border-t border-dotted border-brass-dim pt-2.5 text-[13px] text-muted">
                  <span>{tab === "proximos" ? "Pagar na barbearia" : "Total"}</span>
                  <span className="font-display text-[22px] text-bone">{formatPrice(a.price_cents)}</span>
                </div>
                {tab === "historico" &&
                  a.status === "completed" &&
                  (a.reviews ? (
                    <span className="mt-2 block text-[13px] text-brand">
                      {"★".repeat(a.reviews.rating)}
                      <span className="text-line-2">{"★".repeat(5 - a.reviews.rating)}</span>
                      <span className="ml-2 text-muted">Sua avaliação</span>
                    </span>
                  ) : (
                    <div className="mt-3">
                      <ReviewForm appointmentId={a.id} autoFocus={avaliar === a.id} />
                    </div>
                  ))}
              </Ticket>
              {tab === "proximos" &&
                (canChange ? (
                  <div className="flex gap-2.5">
                    <Link
                      href={`/agendar?remarcar=${a.id}`}
                      className={`flex-1 ${hero ? "btn-primary-sm" : "btn-ghost"}`}
                    >
                      Remarcar
                    </Link>
                    <form action={cancelAppointment} className="flex flex-1">
                      <input type="hidden" name="id" value={a.id} />
                      <SubmitButton
                        className="btn-ghost w-full"
                        pendingText="Cancelando..."
                        confirm="Cancelar este agendamento?"
                        confirmLabel="Sim, cancelar"
                        cancelLabel="Manter horário"
                        danger
                      >
                        Cancelar
                      </SubmitButton>
                    </form>
                    <a
                      href={`/meus-agendamentos/calendario/${a.id}`}
                      aria-label="Salvar na agenda do celular"
                      title="Salvar na agenda do celular"
                      className="btn-ghost w-11 shrink-0 px-0 text-brand"
                    >
                      <CalendarIcon size={20} />
                    </a>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[13px] text-muted">
                      Faltam menos de {shop.min_cancel_hours}h. Para mudar, fale com a barbearia
                      {shop.phone ? ` pelo ${shop.phone}` : ""}.
                    </p>
                    <a
                      href={`/meus-agendamentos/calendario/${a.id}`}
                      aria-label="Salvar na agenda do celular"
                      title="Salvar na agenda do celular"
                      className="btn-ghost w-11 shrink-0 px-0 text-brand"
                    >
                      <CalendarIcon size={20} />
                    </a>
                  </div>
                ))}
            </article>
          );
        })}
      </div>

      {tab === "proximos" && !!waiting?.length && (
        <section className="mt-3 flex flex-col">
          <h2 className="section-title mb-2">Lista de espera</h2>
          {waiting.map((w) => (
            <div key={w.id} className="flex items-center gap-3 border-b border-line py-3.5">
              <span className="flex flex-1 flex-col">
                <b className="text-[15px]">
                  {WEEKDAY_LONG[weekday(w.day)]}, {dayNumber(w.day)} {monthShort(w.day).toLowerCase()}
                </b>
                <span className="text-[13px] text-muted">
                  {w.barbers?.name ? `Com ${w.barbers.name}` : "Qualquer barbeiro"} · avisamos se vagar um horário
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

      {last && (
        <Link
          href={`/agendar?servicos=${[last.service_id, ...(last.extra_service_ids ?? [])].join(",")}&barbeiro=${last.barber_id}`}
          className="mt-3 flex items-center gap-3.5 border-y border-line py-3.5 lg:max-w-md"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-card-2 text-brass">
            <RepeatIcon />
          </span>
          <span className="flex flex-1 flex-col gap-0.5">
            <b className="text-[15px]">Repetir último corte</b>
            <span className="text-[13px] text-muted">
              {last.services_label ?? last.services?.name} com {last.barbers?.name}
            </span>
          </span>
          <span className="text-muted">
            <NextIcon />
          </span>
        </Link>
      )}
    </main>
  );
}
