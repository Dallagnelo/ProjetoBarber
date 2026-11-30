import Link from "next/link";
import { Suspense } from "react";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { ChatIcon, MapPinIcon, PlusIcon, StarIcon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { PageSkeleton } from "@/components/skeleton";
import { initials, firstName, formatDuration, formatPrice } from "@/lib/format";
import { formatTime } from "@/lib/time";
import { dayLabel, loadHome, rating1 } from "../_inicio/data";

// Proposta C — "Clássico": topo amarelo forte, tabela de preços de barbearia e equipe em retratos.
export default function HomeC() {
  return (
    <MobileShell active="inicio">
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
      <BottomNav active="inicio" />
    </MobileShell>
  );
}

async function Content() {
  const d = await loadHome();
  const { profile, shop, tz, nextAppt } = d;

  return (
    <main className="flex flex-1 flex-col pb-6">
      {/* Topo amarelo */}
      <section className="bg-brand px-5 pb-12 pt-5 text-ink">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-mark.png" alt="" className="h-10 w-10 rounded-full bg-ink object-cover" />
            <span className="text-[13px] font-bold leading-tight">
              {shop.name}
              {d.status && (
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className={`h-1.5 w-1.5 rounded-full ${d.status.open ? "bg-[#0a7a43]" : "bg-ink/50"}`} />
                  {d.status.label}
                </span>
              )}
            </span>
          </span>
          {profile ? (
            <span className="rounded-full bg-ink text-bone">
              <NotificationBell />
            </span>
          ) : (
            <Link href="/login" className="rounded-full bg-ink px-3.5 py-2 text-[13px] font-bold text-brand">
              Entrar
            </Link>
          )}
        </div>

        {nextAppt ? (
          <div className="mt-7">
            <span className="eyebrow">
              {profile ? `${firstName(profile.full_name).toUpperCase()}, ` : ""}SEU PRÓXIMO HORÁRIO
            </span>
            <div className="font-display mt-3 text-[76px] leading-[0.85]">
              {dayLabel(nextAppt.starts_at, tz)} {formatTime(new Date(nextAppt.starts_at), tz)}
            </div>
            <div className="mt-2 text-[15px] font-semibold">
              {nextAppt.services_label ?? nextAppt.services?.name} com {nextAppt.barbers?.name}
            </div>
            <div className="mt-5 flex gap-2">
              <Link
                href="/meus-agendamentos"
                className="flex h-12 flex-1 items-center justify-center rounded-full bg-ink text-sm font-bold text-brand"
              >
                Ver detalhes
              </Link>
              <Link
                href="/agendar"
                className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full border-2 border-ink text-sm font-bold"
              >
                <PlusIcon size={16} />
                Novo horário
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-7">
            <span className="eyebrow">{profile ? `OLÁ, ${firstName(profile.full_name).toUpperCase()}` : "BEM-VINDO"}</span>
            <div className="font-display mt-3 text-[76px] leading-[0.85]">
              BORA DAR
              <br />
              UM TRATO?
            </div>
            <Link
              href="/agendar"
              className="mt-5 flex h-13 items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-bold text-brand"
            >
              <PlusIcon size={18} />
              Agendar horário
            </Link>
          </div>
        )}
      </section>

      {/* Folha preta sobreposta */}
      <div className="-mt-6 flex flex-col gap-8 rounded-t-[28px] bg-ink px-5 pt-7">
        {/* Tabela de preços */}
        <section className="flex flex-col gap-1">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-display m-0 text-[30px]">TABELA DE PREÇOS</h2>
            {d.totalReviews > 0 && (
              <span className="flex items-center gap-1 text-[13px] text-muted">
                <StarIcon size={14} className="fill-brand text-brand" />
                <b className="text-bone">{rating1(d.avg)}</b>
              </span>
            )}
          </div>
          {d.services.map((s) => (
            <Link
              key={s.id}
              href={`/agendar?servico=${s.id}`}
              className="flex items-baseline gap-2 border-b border-line py-3 last:border-0"
            >
              <span className="flex flex-col">
                <span className="text-[15px] font-bold">{s.name}</span>
                <span className="text-xs text-muted">{formatDuration(s.duration_minutes)}</span>
              </span>
              <span aria-hidden="true" className="mb-1 flex-1 self-center border-b-2 border-dotted border-line-2" />
              <span className="font-display text-[24px] leading-none text-brand">{formatPrice(s.price_cents)}</span>
            </Link>
          ))}
        </section>

        {/* Equipe em retratos */}
        {!!d.barbers.length && (
          <section id="equipe" className="flex scroll-mt-6 flex-col gap-3">
            <h2 className="font-display m-0 text-[30px]">A EQUIPE</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {d.barbers.map((b) => (
                <Link
                  key={b.id}
                  href={`/agendar?barbeiro=${b.id}`}
                  className="relative aspect-[3/4] overflow-hidden rounded-[20px] bg-card"
                >
                  {b.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.photo_url} alt="" className="absolute inset-0 h-full w-full object-cover grayscale" />
                  ) : (
                    <span className="font-display absolute inset-0 flex items-center justify-center text-6xl text-line-2">
                      {initials(b.name)}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
                  <span className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                    <span className="font-display text-[24px] leading-[0.95]">{b.name}</span>
                    {b.rating && (
                      <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-ink">
                        <StarIcon size={11} className="fill-ink" />
                        {rating1(Number(b.rating.average))}
                      </span>
                    )}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {!!d.products.length && (
          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display m-0 text-[30px]">PRODUTOS</h2>
              <Link href="/produtos" className="text-[13px] font-semibold text-brand">
                Ver vitrine
              </Link>
            </div>
            <div className="-mx-5 flex snap-x scroll-px-5 gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
              {d.products.map((p) => (
                <div key={p.id} className="w-[46%] shrink-0 snap-start">
                  <ProductCard product={p} shopPhone={shop.phone} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Onde estamos */}
        <section className="flex gap-2">
          {d.mapsUrl && (
            <a href={d.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost flex-1">
              <MapPinIcon size={18} className="text-brand" />
              Como chegar
            </a>
          )}
          {d.waUrl && (
            <a href={d.waUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost flex-1">
              <ChatIcon size={18} className="text-brand" />
              WhatsApp
            </a>
          )}
        </section>
      </div>
    </main>
  );
}
