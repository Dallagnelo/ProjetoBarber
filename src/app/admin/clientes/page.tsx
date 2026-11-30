import { Alert, Avatar } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { getShop, requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { shortDate, ymdInTz } from "@/lib/time";
import { resetNoShows, setRole } from "../actions";

export default async function ClientesPage({ searchParams }: PageProps<"/admin/clientes">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const [{ supabase, userId }, shop] = await Promise.all([requireAdmin(), getShop()]);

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
    { visits: number; spent: number; last: string | null; next: string | null; noShows: number }
  >();
  const now = new Date().toISOString();
  for (const a of appts ?? []) {
    const s = stats.get(a.client_id!) ?? { visits: 0, spent: 0, last: null, next: null, noShows: 0 };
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

  const list = (people ?? []).filter(
    (p) => !q || p.full_name.toLowerCase().includes(q) || (p.phone ?? "").includes(q),
  );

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

      {typeof params.erro === "string" && <Alert kind="error">{params.erro}</Alert>}
      {typeof params.ok === "string" && <Alert kind="ok">{params.ok}</Alert>}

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
              <th className="px-5 py-3 font-semibold">Acesso</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-4 text-muted">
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
                        <b>{p.full_name || "Sem nome"}</b>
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
                  <td className="px-5 py-3">
                    <form action={setRole} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={p.id} />
                      <select
                        name="role"
                        defaultValue={p.role}
                        aria-label={`Acesso de ${p.full_name}`}
                        disabled={p.id === userId}
                        className="field h-9 w-32 py-0"
                      >
                        <option value="client">Cliente</option>
                        <option value="barber">Barbeiro</option>
                        <option value="admin">Admin</option>
                      </select>
                      {p.id !== userId && (
                        <SubmitButton className="text-[13px] font-semibold text-brand" pendingText="...">
                          Salvar
                        </SubmitButton>
                      )}
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted">
        Barbeiros veem só a própria agenda. Admins veem tudo. Para mostrar alguém como barbeiro na hora de agendar,
        cadastre-o em Cadastros &gt; Barbeiros. Quem falta muito tem o agendamento online pausado (regra em Cadastros &gt;
        Barbearia); use &quot;Zerar faltas&quot; para liberar.
      </p>
    </main>
  );
}
