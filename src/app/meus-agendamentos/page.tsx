import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Suspense } from "react";
import { Alert, StatusPill } from "@/components/ui";
import { BottomNav, MobileShell } from "@/components/shell";
import { CalendarIcon, NextIcon, RepeatIcon } from "@/components/icons";
import { getShop, requireUser } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { formatTime, nowMs, shortDate, ymdInTz } from "@/lib/time";
import { cancelAppointment } from "./actions";

export default function MeusAgendamentosPage({
  searchParams,
}: PageProps<"/meus-agendamentos">) {
  return (
    <MobileShell active="agenda" size="medium">
      <Suspense
        fallback={
          <main className="flex-1 px-5 py-7 text-muted">Carregando...</main>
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
  const tab = params.aba === "historico" ? "historico" : "proximos";
  const ok = typeof params.ok === "string" ? OK_MSG[params.ok] : undefined;
  const erro = typeof params.erro === "string" ? params.erro : undefined;

  const { supabase, userId } = await requireUser("/meus-agendamentos");
  const shop = await getShop();
  const tz = shop.timezone;
  const nowIso = new Date().toISOString();

  const base = supabase
    .from("appointments")
    .select(
      "id, starts_at, status, price_cents, service_id, barber_id, services(name), barbers(name)",
    )
    .eq("client_id", userId);

  const { data: list } =
    tab === "proximos"
      ? await base
          .eq("status", "scheduled")
          .gte("starts_at", nowIso)
          .order("starts_at")
      : await base
          .or(`status.neq.scheduled,starts_at.lt.${nowIso}`)
          .order("starts_at", { ascending: false })
          .limit(30);

  const { data: last } = await supabase
    .from("appointments")
    .select("service_id, barber_id, services(name), barbers(name)")
    .eq("client_id", userId)
    .in("status", ["completed", "scheduled"])
    .order("starts_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const cancelLimit = nowMs() + shop.min_cancel_hours * 3600000;

  return (
    <main className="flex flex-1 flex-col gap-[18px] px-5 pb-4 pt-7 lg:pt-4">
      <h1 className="font-display m-0 text-[44px] leading-[0.95]">
        MEUS
        <br />
        AGENDAMENTOS
      </h1>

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

      {!list?.length && (
        <div className="card flex flex-col items-start gap-3 p-5">
          <p className="text-muted">
            {tab === "proximos"
              ? "Você não tem horários marcados."
              : "Nenhum atendimento por aqui ainda."}
          </p>
          <Link href="/agendar" className="btn-primary-sm">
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
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span
                    className={`font-display text-[34px] leading-none ${highlight ? "text-brand" : ""}`}
                  >
                    {shortDate(ymdInTz(start, tz))} · {formatTime(start, tz)}
                  </span>
                  <span className="text-[15px] font-semibold">
                    {a.services?.name}
                  </span>
                  <span className="text-[13px] text-muted">
                    com {a.barbers?.name} · {formatPrice(a.price_cents)}
                  </span>
                </div>
                {(highlight || tab === "historico") && (
                  <StatusPill status={a.status} />
                )}
              </div>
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
          href={`/agendar?servico=${last.service_id}&barbeiro=${last.barber_id}`}
          className="flex items-center gap-3.5 rounded-[20px] border border-dashed border-line-2 p-[18px]"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-card text-brand">
            <RepeatIcon />
          </span>
          <span className="flex flex-1 flex-col gap-0.5">
            <b className="text-[15px]">Repetir último corte</b>
            <span className="text-[13px] text-muted">
              {last.services?.name} com {last.barbers?.name}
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
