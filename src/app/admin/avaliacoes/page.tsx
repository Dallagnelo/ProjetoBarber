import { Suspense } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Avatar } from "@/components/ui";
import { getShop, requireStaff } from "@/lib/auth";
import { shortDate, ymdInTz } from "@/lib/time";
import { deleteReview } from "../actions";
import { PageSkeleton } from "@/components/skeleton";

export default function AvaliacoesPage({ searchParams }: PageProps<"/admin/avaliacoes">) {
  return (
    <Suspense fallback={<PageSkeleton variant="admin" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function stars(n: number) {
  return (
    <span className="text-brand" aria-label={`${n} de 5`}>
      {"★".repeat(n)}
      <span className="text-line-2">{"★".repeat(5 - n)}</span>
    </span>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/admin/avaliacoes">, "searchParams">) {
  const params = await searchParams;
  const [{ supabase, profile }, shop] = await Promise.all([requireStaff(), getShop()]);
  const isAdmin = profile.role === "admin";
  const barberFilter = typeof params.barbeiro === "string" ? params.barbeiro : "";

  let q = supabase
    .from("reviews")
    .select("id, rating, comment, created_at, client_name, barber_id, barbers(name), appointments(services_label)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (barberFilter) q = q.eq("barber_id", barberFilter);
  const [{ data: reviews }, { data: ratings }, { data: barbers }] = await Promise.all([
    q,
    supabase.rpc("barber_ratings"),
    supabase.from("barbers").select("id, name").order("name"),
  ]);

  const all = ratings ?? [];
  const total = all.reduce((t, r) => t + r.total, 0);
  const avg = total ? all.reduce((t, r) => t + Number(r.average) * r.total, 0) / total : 0;

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <header className="flex flex-col gap-0.5">
        <span className="eyebrow text-brass">{total} AVALIAÇÕES</span>
        <h1 className="font-display m-0 text-5xl leading-none">AVALIAÇÕES</h1>
      </header>
      {typeof params.ok === "string" && <Alert kind="ok">{params.ok}</Alert>}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <div className="card flex flex-col gap-1 p-4">
          <span className="text-xs text-muted">Média geral</span>
          <b className="font-display text-4xl leading-none text-brand">{total ? avg.toFixed(1).replace(".", ",") : "—"}</b>
        </div>
        {(barbers ?? []).map((b) => {
          const r = all.find((x) => x.barber_id === b.id);
          return (
            <a
              key={b.id}
              href={barberFilter === b.id ? "/admin/avaliacoes" : `/admin/avaliacoes?barbeiro=${b.id}`}
              className={`card flex flex-col gap-1 p-4 ${barberFilter === b.id ? "border-brand" : ""}`}
            >
              <span className="text-xs text-muted">{b.name}</span>
              <b className="font-display text-4xl leading-none">
                {r ? Number(r.average).toFixed(1).replace(".", ",") : "—"}
              </b>
              <span className="text-xs text-muted">{r ? `${r.total} avaliações` : "Sem avaliações"}</span>
            </a>
          );
        })}
      </section>

      <section className="flex flex-col gap-3">
        {!reviews?.length && (
          <p className="card p-5 text-muted">
            Ainda não há avaliações. Quando um atendimento é marcado como atendido, o cliente recebe um pedido para avaliar.
          </p>
        )}
        {reviews?.map((r) => (
          <article key={r.id} className="card flex gap-3.5 p-4">
            <Avatar name={r.client_name || "?"} size={40} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <b>{r.client_name || "Cliente"}</b>
                {stars(r.rating)}
                <span className="text-xs text-muted">
                  {shortDate(ymdInTz(new Date(r.created_at), shop.timezone))} · {r.appointments?.services_label ?? "Serviço"}{" "}
                  com {r.barbers?.name}
                </span>
              </div>
              {r.comment ? <p className="m-0 text-sm">{r.comment}</p> : <p className="m-0 text-sm text-muted">Sem comentário.</p>}
            </div>
            {isAdmin && (
              <form action={deleteReview}>
                <input type="hidden" name="id" value={r.id} />
                <SubmitButton className="text-xs font-semibold text-muted" pendingText="..." confirm="Remover esta avaliação?">
                  Remover
                </SubmitButton>
              </form>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
