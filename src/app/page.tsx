import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/ui";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { PlusIcon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { PushBanner } from "@/components/push";
import { getSession, getShop } from "@/lib/auth";
import { firstName, formatDuration, formatPrice } from "@/lib/format";
import { formatTime, shortDate, ymdInTz } from "@/lib/time";

export default function Home() {
  return (
    <MobileShell active="inicio">
      <Suspense
        fallback={
          <main className="flex-1 px-5 py-7 text-muted">Carregando...</main>
        }
      >
        <HomeContent />
      </Suspense>
      <BottomNav active="inicio" />
    </MobileShell>
  );
}

async function HomeContent() {
  const [{ supabase, userId, profile }, shop] = await Promise.all([
    getSession(),
    getShop(),
  ]);
  const tz = shop.timezone;

  const [{ data: services }, nextAppt, { data: products }] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, duration_minutes, price_cents")
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    userId
      ? supabase
          .from("appointments")
          .select("id, starts_at, status, services_label, services(name), barbers(name)")
          .eq("client_id", userId)
          .eq("status", "scheduled")
          .gt("starts_at", new Date().toISOString())
          .order("starts_at")
          .limit(1)
          .maybeSingle()
          .then((r) => r.data)
      : Promise.resolve(null),
    supabase
      .from("products")
      .select(
        "id, name, description, category_id, price_cents, image_path, in_stock, product_categories(name)",
      )
      .eq("active", true)
      .eq("in_stock", true)
      .order("sort_order")
      .order("name")
      .limit(4),
  ]);

  return (
    <main className="flex flex-1 flex-col gap-6 px-5 pb-4 pt-7 lg:gap-8 lg:pt-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="lg:hidden">
            <LogoMark />
          </span>
          <div className="flex flex-col">
            {profile ? (
              <>
                <span className="text-[13px] text-muted">
                  Bem-vindo de volta
                </span>
                <span className="text-lg font-bold lg:text-2xl">
                  Olá, {firstName(profile.full_name) || "cliente"}
                </span>
              </>
            ) : (
              <>
                <span className="text-[13px] text-muted">Bem-vindo à</span>
                <span className="text-lg font-bold lg:text-2xl">
                  {shop.name}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {profile && profile.role !== "client" ? (
            <Link
              href="/admin"
              className="text-[13px] font-semibold text-brand"
            >
              Painel
            </Link>
          ) : !profile ? (
            <Link
              href="/login"
              className="text-[13px] font-semibold text-brand"
            >
              Entrar
            </Link>
          ) : null}
          {profile && <NotificationBell className="lg:hidden" />}
        </div>
      </header>

      {profile && <PushBanner />}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch lg:gap-8">
        {nextAppt ? (
          <section className="flex flex-col gap-3.5 rounded-[20px] bg-brand p-5 text-ink lg:justify-between lg:gap-6 lg:rounded-3xl lg:p-8">
            <div className="flex items-center justify-between">
              <span className="eyebrow">PRÓXIMO HORÁRIO</span>
              <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-bold text-brand">
                Confirmado
              </span>
            </div>
            <div className="font-display text-[44px] leading-[0.95] lg:text-[72px]">
              {shortDate(ymdInTz(new Date(nextAppt.starts_at), tz))}
              <br />
              {formatTime(new Date(nextAppt.starts_at), tz)}
            </div>
            <div className="text-[15px] font-semibold">
              {(nextAppt.services_label ?? nextAppt.services?.name)} com {nextAppt.barbers?.name}
            </div>
            <div className="flex gap-2">
              <Link
                href="/meus-agendamentos"
                className="flex h-11 flex-1 items-center justify-center rounded-xl bg-ink text-sm font-bold text-brand"
              >
                Ver detalhes
              </Link>
              <Link
                href={`/agendar?remarcar=${nextAppt.id}`}
                className="flex h-11 flex-1 items-center justify-center rounded-xl border-[1.5px] border-ink text-sm font-bold"
              >
                Remarcar
              </Link>
            </div>
          </section>
        ) : (
          <section className="flex flex-col gap-2 rounded-[20px] bg-brand p-5 text-ink lg:justify-between lg:gap-6 lg:rounded-3xl lg:p-8">
            <span className="eyebrow">{shop.name.toUpperCase()}</span>
            <div className="font-display text-[52px] leading-[0.92] lg:text-[88px]">
              SEU HORÁRIO.
              <br />
              SEU ESTILO.
            </div>
            {shop.address && (
              <p className="text-sm font-medium">{shop.address}</p>
            )}
            <Link
              href="/agendar"
              className="mt-2 hidden h-12 items-center justify-center gap-2 self-start rounded-xl bg-ink px-6 text-[15px] font-bold text-brand lg:flex"
            >
              <PlusIcon size={18} />
              Agendar horário
            </Link>
          </section>
        )}

        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display m-0 text-[26px]">SERVIÇOS</h2>
            <Link
              href="/agendar"
              className="text-[13px] font-semibold text-brand"
            >
              Ver todos
            </Link>
          </div>
          {services?.length ? (
            <div className="grid grid-cols-2 gap-2.5">
              {services.slice(0, 6).map((s) => (
                <Link
                  key={s.id}
                  href={`/agendar?servico=${s.id}`}
                  className="card flex flex-col gap-1.5 p-3.5 hover:border-line-2 lg:p-5"
                >
                  <span className="text-[15px] font-bold">{s.name}</span>
                  <span className="text-[13px] text-muted">
                    {formatDuration(s.duration_minutes)}
                  </span>
                  <span className="text-base font-bold text-brand">
                    {formatPrice(s.price_cents)}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="card p-4 text-sm text-muted">
              Nenhum serviço cadastrado ainda.
            </p>
          )}
        </section>
      </div>

      {!!products?.length && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display m-0 text-[26px]">PRODUTOS</h2>
            <Link
              href="/produtos"
              className="text-[13px] font-semibold text-brand"
            >
              Ver vitrine
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
            {products.map((p) => (
              <ProductCard
                key={p.id}
                product={{ ...p, category: p.product_categories?.name ?? null }}
                shopPhone={shop.phone}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
