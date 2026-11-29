import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatDuration, formatPrice } from "@/lib/format";

export default function Home() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 opacity-60">Carregando...</main>}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const supabase = await createClient();

  const [{ data: shop }, { data: services }, { data: barbers }, { data: claims }] =
    await Promise.all([
      supabase.from("shop_settings").select("name, address, phone").single(),
      supabase
        .from("services")
        .select("id, name, description, duration_minutes, price_cents")
        .eq("active", true)
        .order("sort_order"),
      supabase.from("barbers").select("id, name, bio").eq("active", true).order("name"),
      supabase.auth.getClaims(),
    ]);

  const loggedIn = Boolean(claims?.claims?.sub);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <header className="mb-10 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{shop?.name ?? "Barbearia"}</h1>
          {shop?.address && <p className="mt-1 text-sm opacity-70">{shop.address}</p>}
          {shop?.phone && <p className="text-sm opacity-70">{shop.phone}</p>}
        </div>
        <nav className="flex gap-3 text-sm">
          {loggedIn ? (
            <>
              <Link href="/meus-agendamentos" className="underline">
                Meus agendamentos
              </Link>
              <form action="/auth/sair" method="post">
                <button className="underline">Sair</button>
              </form>
            </>
          ) : (
            <Link href="/login" className="underline">
              Entrar
            </Link>
          )}
        </nav>
      </header>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Serviços</h2>
        {services?.length ? (
          <ul className="divide-y divide-current/10 rounded-lg border border-current/10">
            {services.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 p-4">
                <div>
                  <p className="font-medium">{s.name}</p>
                  {s.description && <p className="text-sm opacity-70">{s.description}</p>}
                  <p className="text-sm opacity-70">{formatDuration(s.duration_minutes)}</p>
                </div>
                <p className="font-semibold">{formatPrice(s.price_cents)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="opacity-70">Nenhum serviço cadastrado ainda.</p>
        )}
      </section>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Barbeiros</h2>
        {barbers?.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {barbers.map((b) => (
              <li key={b.id} className="rounded-lg border border-current/10 p-4">
                <p className="font-medium">{b.name}</p>
                {b.bio && <p className="text-sm opacity-70">{b.bio}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="opacity-70">Nenhum barbeiro cadastrado ainda.</p>
        )}
      </section>

      <Link
        href={loggedIn ? "/agendar" : "/login?next=/agendar"}
        className="inline-block rounded-lg bg-foreground px-6 py-3 font-semibold text-background"
      >
        Agendar horário
      </Link>
    </main>
  );
}
