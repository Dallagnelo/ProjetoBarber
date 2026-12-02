import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/ui";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { ChatIcon, MapPinIcon, NextIcon, ScissorsIcon, StarIcon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { PageSkeleton } from "@/components/skeleton";
import { firstName, formatDuration, formatPrice } from "@/lib/format";
import { formatTime } from "@/lib/time";
import { dayLabel, loadHome, rating1 } from "../_inicio/data";

// TELA DE TESTE (rascunho): Início na direção "Premium escuro com fotos".
// Foto grande na capa, barbeiros em cartões altos com foto, serviços em lista com miniatura.
// Não aparece em nenhum menu; serve só para o Vitor comparar no celular.
export const metadata = { robots: { index: false } };

export default function TestePremium() {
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
  const cover = d.services.find((s) => s.photo_url)?.photo_url ?? null;

  return (
    <main className="flex flex-1 flex-col bg-black pb-8">
      {/* Capa com foto */}
      <section className="relative min-h-[460px] overflow-hidden lg:mx-5 lg:mt-2 lg:min-h-[420px] lg:rounded-[28px]">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 bg-[radial-gradient(90%_70%_at_70%_20%,#5a4726,#000)]" />
        )}
        <span className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-black" />

        <div className="relative flex items-center justify-between px-5 pt-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-mark.png" alt="" className="h-9 w-9 object-contain" />
          {profile ? (
            <span className="flex items-center gap-3">
              {profile.role !== "client" && (
                <Link
                  href="/admin"
                  className="rounded-full bg-black/40 px-3 py-1.5 text-[13px] font-semibold backdrop-blur lg:hidden"
                >
                  Painel
                </Link>
              )}
              <NotificationBell className="lg:hidden" />
            </span>
          ) : (
            <Link href="/login" className="rounded-full bg-black/40 px-3.5 py-1.5 text-[13px] font-semibold backdrop-blur">
              Entrar
            </Link>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 px-5 pb-6 lg:px-10 lg:pb-10">
          <span className="text-[13px] font-medium text-white/70">
            {profile ? `Olá, ${firstName(profile.full_name) || "cliente"}` : "Bem-vindo à"}
          </span>
          <h1 className="m-0 text-[40px] font-bold leading-[1] tracking-[-0.02em] text-white lg:text-[56px]">
            {shop.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {d.status && (
              <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-semibold backdrop-blur">
                <span className={`h-2 w-2 rounded-full ${d.status.open ? "bg-ok" : "bg-muted"}`} />
                {d.status.label}
              </span>
            )}
            {d.totalReviews > 0 && (
              <span className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur">
                <StarIcon size={13} className="fill-brand text-brand" />
                <b>{rating1(d.avg)}</b>
                <span className="text-white/60">({d.totalReviews})</span>
              </span>
            )}
          </div>
          <div className="mt-2 flex gap-2 lg:max-w-[460px]">
            <Link
              href="/agendar"
              className="flex h-14 flex-1 items-center justify-center rounded-full bg-brand text-[17px] font-bold text-ink transition-colors hover:bg-brand-hover"
            >
              Agendar horário
            </Link>
            {d.waUrl && (
              <a
                href={d.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur"
              >
                <ChatIcon size={22} />
              </a>
            )}
            {d.mapsUrl && (
              <a
                href={d.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ver no mapa"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur"
              >
                <MapPinIcon size={22} />
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-9 px-5 pt-2 lg:mt-8">
        {/* Próximo horário */}
        {nextAppt && (
          <Link
            href="/meus-agendamentos"
            className="flex items-center gap-3.5 rounded-3xl border border-white/10 bg-[#161616] p-3.5 lg:max-w-[520px]"
          >
            <Avatar name={nextAppt.barbers?.name ?? "?"} src={nextAppt.barbers?.photo_url} size={56} className="!rounded-2xl" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-xs font-medium text-white/50">Seu próximo horário</span>
              <span className="truncate text-[15px] font-bold">{nextAppt.services_label ?? nextAppt.services?.name}</span>
              <span className="truncate text-[13px] text-white/70">
                {dayLabel(nextAppt.starts_at, tz)} às {formatTime(new Date(nextAppt.starts_at), tz)} com{" "}
                {firstName(nextAppt.barbers?.name ?? "")}
              </span>
            </span>
            <NextIcon size={20} className="text-brand" />
          </Link>
        )}

        {/* Barbeiros em cartões altos com foto */}
        {!!d.barbers.length && (
          <section className="flex flex-col gap-3.5">
            <Title title="Nossos barbeiros" />
            <div className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:px-0">
              {d.barbers.map((b) => (
                <Link
                  key={b.id}
                  href={`/agendar?barbeiro=${b.id}`}
                  className="relative aspect-[3/4] w-[44%] shrink-0 snap-start overflow-hidden rounded-3xl bg-[#161616] lg:w-auto"
                >
                  {b.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.photo_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <Avatar name={b.name} size={72} />
                    </span>
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
                  {b.rating && (
                    <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-xs font-bold backdrop-blur">
                      <StarIcon size={11} className="fill-brand text-brand" />
                      {rating1(Number(b.rating.average))}
                    </span>
                  )}
                  <span className="absolute inset-x-3 bottom-3 flex flex-col">
                    <span className="truncate text-[17px] font-bold leading-tight">{firstName(b.name)}</span>
                    <span className="text-xs font-semibold text-brand">Agendar</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Serviços em lista com miniatura */}
        <section className="flex flex-col gap-3.5">
          <Title title="Serviços" href="/agendar" link="Ver todos" />
          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:gap-3">
            {d.services.slice(0, 5).map((s) => (
              <Link
                key={s.id}
                href={`/agendar?servico=${s.id}`}
                className="flex items-center gap-3.5 rounded-3xl bg-[#161616] p-2.5 pr-4"
              >
                <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-[#222]">
                  {s.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.photo_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-brand">
                      <ScissorsIcon size={24} />
                    </span>
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-bold">{s.name}</span>
                  <span className="text-[13px] text-white/50">{formatDuration(s.duration_minutes)}</span>
                </span>
                <span className="text-[15px] font-bold text-brand">{formatPrice(s.price_cents)}</span>
              </Link>
            ))}
          </div>
        </section>

        {!!d.products.length && (
          <section className="flex flex-col gap-3.5">
            <Title title="Produtos" href="/produtos" link="Ver vitrine" />
            <div className="-mx-5 flex snap-x scroll-px-5 gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:px-0">
              {d.products.map((p) => (
                <div key={p.id} className="w-[46%] shrink-0 snap-start lg:w-auto">
                  <ProductCard product={p} shopPhone={shop.phone} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function Title({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 className="m-0 text-[20px] font-bold tracking-[-0.01em]">{title}</h2>
      {href && link && (
        <Link href={href} className="text-[13px] font-semibold text-brand">
          {link}
        </Link>
      )}
    </div>
  );
}
