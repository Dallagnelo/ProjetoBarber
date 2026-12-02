import Link from "next/link";
import { headers } from "next/headers";
import { ChatIcon } from "@/components/icons";
import { Alert, Avatar } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { getShop, requireAdmin } from "@/lib/auth";
import { firstName, formatPrice, whatsappLink } from "@/lib/format";
import { nowMs, shortDate, ymdInTz } from "@/lib/time";
import { resetNoShows } from "../actions";

export default async function ClientesPage({ searchParams }: PageProps<"/admin/clientes">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const away = params.ver === "sumidos";
  const days = [30, 60, 90].includes(Number(params.dias)) ? Number(params.dias) : 30;
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);

  const [{ data: people }, { data: appts }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone, role, created_at, no_show_reset_at").order("full_name"),
    supabase
      .from("appointments")
      .select("client_id, status, price_cents, starts_at")
      .not("client_id", "is", null)
      .order("starts_at", { ascending: false })
      .limit(5000),
  ]);

  const resetAt = new Map((people ?? []).map((p) => [p.id, p.no_show_reset_at]));
  const stats = new Map<
    string,
    {
      visits: number;
      spent: number;
      last: string | null;
      next: string | null;
      noShows: number;
    }
  >();
  const now = new Date().toISOString();
  for (const a of appts ?? []) {
    const s = stats.get(a.client_id!) ?? {
      visits: 0,
      spent: 0,
      last: null,
      next: null,
      noShows: 0,
    };
    const reset = resetAt.get(a.client_id!);
    if (a.status === "no_show" && (!reset || a.starts_at > reset)) s.noShows += 1;
    if (a.status === "completed") {
      s.visits += 1;
      s.spent += a.price_cents;
      s.last ??= a.starts_at;
    }
    if (a.status === "scheduled" && a.starts_at > now) s.next = a.starts_at;
    stats.set(a.client_id!, s);
  }

  // sumidos: já foram atendidos, não têm horário marcado e não voltam há X dias
  const cutoff = new Date(nowMs() - days * 86400000).toISOString();
  const awayList = (people ?? [])
    .filter((p) => p.role === "client")
    .map((p) => ({ p, s: stats.get(p.id) }))
    .filter(({ s }) => s?.last && !s.next && s.last < cutoff)
    .sort((a, b) => b.s!.last!.localeCompare(a.s!.last!));
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = `${h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https")}://${host}`;
  const comeBack = (name: string) =>
    `Olá, ${firstName(name) || "tudo bem"}! Aqui é da ${shop.name}. Faz um tempinho que você não aparece por aqui. Bora deixar o visual em dia? É só escolher o horário: ${origin}/agendar`;

  const list = (people ?? []).filter((p) => !q || p.full_name.toLowerCase().includes(q) || (p.phone ?? "").includes(q));

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="eyebrow text-brass">{(people ?? []).length} CONTAS</span>
          <h1 className="font-display m-0 text-5xl leading-none">CLIENTES</h1>
        </div>
        <form action="/admin/clientes" className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="Buscar nome ou telefone" className="field h-11 w-64 py-0" />
          <button className="btn-ghost">Buscar</button>
        </form>
      </header>

      <div role="tablist" className="-mt-2 flex gap-1 self-start overflow-x-auto rounded-xl bg-card p-1">
        {(
          [
            [false, "Todos", "/admin/clientes"],
            [true, `Sumidos (${awayList.length})`, `/admin/clientes?ver=sumidos&dias=${days}`],
          ] as const
        ).map(([isAway, label, href]) => (
          <Link
            key={label}
            role="tab"
            aria-selected={away === isAway}
            href={href}
            className={`flex h-9 shrink-0 items-center rounded-[9px] px-3.5 text-[13px] ${
              away === isAway ? "bg-brand font-bold text-ink" : "font-semibold text-muted"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {typeof params.erro === "string" && <Alert kind="error">{params.erro}</Alert>}
      {typeof params.ok === "string" && <Alert kind="ok">{params.ok}</Alert>}

      {away && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-sm text-muted">
              Clientes que já cortaram aqui, não têm horário marcado e não voltam há mais de {days} dias. Toque em
              &quot;Chamar&quot; para mandar um convite pronto no WhatsApp.
            </p>
            <div className="flex gap-1 rounded-xl bg-card p-1">
              {[30, 60, 90].map((d) => (
                <Link
                  key={d}
                  href={`/admin/clientes?ver=sumidos&dias=${d}`}
                  aria-current={d === days ? "true" : undefined}
                  className={`flex h-8 items-center rounded-lg px-3 text-[13px] ${
                    d === days ? "bg-card-2 font-bold text-bone" : "font-semibold text-muted"
                  }`}
                >
                  {d} dias
                </Link>
              ))}
            </div>
          </div>
          {awayList.length === 0 ? (
            <p className="card m-0 rounded-[20px] p-5 text-sm text-muted">Ninguém sumido há mais de {days} dias.</p>
          ) : (
            <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 lg:grid-cols-2">
              {awayList.map(({ p, s }) => {
                const since = Math.floor((nowMs() - new Date(s!.last!).getTime()) / 86400000);
                const wa = whatsappLink(p.phone, comeBack(p.full_name));
                return (
                  <li key={p.id} className="card flex items-center gap-3 rounded-[20px] p-4">
                    <Avatar name={p.full_name || "?"} size={40} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <b className="truncate text-sm">{p.full_name || "Sem nome"}</b>
                      <span className="truncate text-xs text-muted">Último corte há {since} dias</span>
                      <span className="truncate text-xs text-muted">
                        {s!.visits} {s!.visits === 1 ? "atendimento" : "atendimentos"} · {formatPrice(s!.spent)}
                      </span>
                    </span>
                    {wa ? (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary-sm shrink-0">
                        <ChatIcon size={18} />
                        Chamar
                      </a>
                    ) : (
                      <span className="shrink-0 text-xs text-muted">Sem WhatsApp</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {!away && (
        <section className="card overflow-x-auto rounded-[20px]">
          <table className="w-full min-w-[820px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="px-5 py-3 font-semibold">Cliente</th>
                <th className="px-3 py-3 font-semibold">Atendimentos</th>
                <th className="px-3 py-3 font-semibold">Total gasto</th>
                <th className="px-3 py-3 font-semibold">Último</th>
                <th className="px-3 py-3 font-semibold">Próximo</th>
                <th className="px-3 py-3 font-semibold">Faltas</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-4 text-muted">
                    Nenhum cliente encontrado.
                  </td>
                </tr>
              )}
              {list.map((p) => {
                const s = stats.get(p.id);
                return (
                  <tr key={p.id} className="border-t border-line">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={p.full_name || "?"} size={36} />
                        <div className="flex flex-col">
                          <b>
                            {p.full_name || "Sem nome"}
                            {p.role !== "client" && (
                              <span className="ml-2 rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-semibold text-brass">
                                {p.role === "admin" ? "Admin" : "Barbeiro"}
                              </span>
                            )}
                          </b>
                          <span className="text-xs text-muted">{p.phone || "Sem telefone"}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">{s?.visits ?? 0}</td>
                    <td className="px-3 py-3">{formatPrice(s?.spent ?? 0)}</td>
                    <td className="px-3 py-3 text-muted">
                      {s?.last ? shortDate(ymdInTz(new Date(s.last), shop.timezone)) : "—"}
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {s?.next ? shortDate(ymdInTz(new Date(s.next), shop.timezone)) : "—"}
                    </td>
                    <td className="px-3 py-3">
                      {s?.noShows ? (
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`font-semibold ${shop.max_no_shows && s.noShows >= shop.max_no_shows ? "text-red-400" : ""}`}
                          >
                            {s.noShows}
                            {shop.max_no_shows && s.noShows >= shop.max_no_shows ? " · pausado" : ""}
                          </span>
                          <form action={resetNoShows}>
                            <input type="hidden" name="id" value={p.id} />
                            <SubmitButton className="text-xs font-semibold text-brand" pendingText="...">
                              Zerar faltas
                            </SubmitButton>
                          </form>
                        </div>
                      ) : (
                        <span className="text-muted">0</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
      <p className="text-xs text-muted">
        Para dar acesso ao painel a alguém (barbeiro ou sócio), vá em Cadastros &gt; Barbeiros. Quem falta muito tem o
        agendamento online pausado (regra em Cadastros &gt; Barbearia); use &quot;Zerar faltas&quot; para liberar.
      </p>
    </main>
  );
}
