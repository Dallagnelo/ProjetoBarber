import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Suspense } from "react";
import { Alert, StatusPill } from "@/components/ui";
import { BottomNav, MobileShell, PageHeader } from "@/components/shell";
import { CalendarIcon, NextIcon, RepeatIcon } from "@/components/icons";
import { getShop, requireUser } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { formatTime, nowMs, shortDate, weekdayShort, ymdInTz } from "@/lib/time";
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

  return (
    <main className="flex flex-1 flex-col gap-[18px] px-5 pb-4 pt-7 lg:pt-4">
      <PageHeader title="Meus horários" />

      {ok && <Alert kind="ok">{ok}</Alert>}
      {erro && <Alert kind="error">{erro}</Alert>}

      <div
        role="tablist"
        className="grid grid-cols-2 gap-1 rounded-[14px] bg-card p-1 lg:max-w-sm"
      >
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
            className={`flex h-10 items-center justify-center rounded-[10px] text-sm ${
              tab === key
                ? "bg-brand font-bold text-ink"
                : "font-semibold text-muted"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {tab === "proximos" && !!waiting?.length && (
        <section className="flex flex-col gap-2">
          <span className="text-[13px] font-bold tracking-[1px] text-muted">LISTA DE ESPERA</span>
          {waiting.map((w) => (
            <div key={w.id} className="card flex items-center gap-3 px-4 py-3">
              <span className="flex flex-1 flex-col">
                <b className="text-[15px]">
                  {weekdayShort(w.day)} {shortDate(w.day)}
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

      {!list?.length && (
        <div className="card flex flex-col items-center gap-3 rounded-[20px] px-6 py-9 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-tint text-brand">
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

      <div className="grid gap-[18px] empty:hidden lg:grid-cols-2">
        {list?.map((a, i) => {
          const start = new Date(a.starts_at);
          const canChange =
            a.status === "scheduled" && start.getTime() > cancelLimit;
          const highlight = tab === "proximos" && i === 0;
          return (
            <article
              key={a.id}
              className="card flex flex-col gap-3.5 rounded-[20px] p-[18px]"
            >
              <div className="flex flex-col gap-1.5">
                <span
                  className={`font-display whitespace-nowrap text-[32px] leading-none ${highlight ? "text-brand" : ""}`}
                >
                  {shortDate(ymdInTz(start, tz))} · {formatTime(start, tz)}
                </span>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[15px] font-semibold">
                      {a.services_label ?? a.services?.name}
                    </span>
                    <span className="text-[13px] text-muted">
                      com {a.barbers?.name} · {formatPrice(a.price_cents)}
                    </span>
                  </div>
                  {(highlight || tab === "historico") && (
                    <StatusPill status={a.status} />
                  )}
                </div>
              </div>
              {tab === "historico" && a.status === "completed" && (
                a.reviews ? (
                  <span className="text-[13px] text-brand">
                    {"★".repeat(a.reviews.rating)}
                    <span className="text-line-2">{"★".repeat(5 - a.reviews.rating)}</span>
                    <span className="ml-2 text-muted">Sua avaliação</span>
                  </span>
                ) : (
                  <ReviewForm appointmentId={a.id} autoFocus={avaliar === a.id} />
                )
              )}
              {tab === "proximos" && (
                <a
                  href={`/meus-agendamentos/calendario/${a.id}`}
                  className="flex items-center gap-2 text-[13px] font-semibold text-brand"
                >
                  <CalendarIcon size={16} />
                  Salvar na agenda do celular
                </a>
              )}
              {tab === "proximos" &&
                (canChange ? (
                  <div className="flex gap-2">
                    <Link
                      href={`/agendar?remarcar=${a.id}`}
                      className={`flex-1 ${highlight ? "btn-primary-sm" : "btn-ghost"}`}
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
                  </div>
                ) : (
                  <p className="text-[13px] text-muted">
                    Faltam menos de {shop.min_cancel_hours}h. Para mudar, fale
                    com a barbearia
                    {shop.phone ? ` pelo ${shop.phone}` : ""}.
                  </p>
                ))}
            </article>
          );
        })}
      </div>

      {last && (
        <Link
          href={`/agendar?servicos=${[last.service_id, ...(last.extra_service_ids ?? [])].join(",")}&barbeiro=${last.barber_id}`}
          className="flex items-center gap-3.5 rounded-[20px] border border-dashed border-line-2 p-[18px]"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-card text-brand">
            <RepeatIcon />
          </span>
          <span className="flex flex-1 flex-col gap-0.5">
            <b className="text-[15px]">Repetir último corte</b>
            <span className="text-[13px] text-muted">
              {last.services_label ?? last.services?.name} com {last.barbers?.name}
            </span>
          </span>
          <span className="text-brand">
            <NextIcon />
          </span>
        </Link>
      )}
    </main>
  );
}
