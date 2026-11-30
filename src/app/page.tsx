import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/ui";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { ChatIcon, MapPinIcon, NextIcon, PlusIcon, ScissorsIcon, StarIcon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { PushBanner } from "@/components/push";
import { PageSkeleton } from "@/components/skeleton";
import { firstName, formatDuration, formatPrice } from "@/lib/format";
import { formatTime } from "@/lib/time";
import { dayLabel, loadHome, rating1 } from "./_inicio/data";

// Início "Estúdio": capa com a marca, serviços em fotos grandes e equipe em círculos.
export default function Home() {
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
      {/* Capa */}
      <section className="relative overflow-hidden px-5 pb-7 pt-5 lg:mx-5 lg:mt-2 lg:rounded-3xl lg:border lg:border-line lg:px-10 lg:py-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_85%_0%,rgba(255,199,0,0.22),transparent_60%)]"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/logo-mark.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 top-6 w-[230px] opacity-[0.2] mix-blend-lighten lg:right-10 lg:top-1/2 lg:w-[340px] lg:-translate-y-1/2"
        />
        <div className="relative flex items-center justify-between">
          <span className="text-[13px] font-semibold text-muted">
            {profile ? `Olá, ${firstName(profile.full_name) || "cliente"}` : "Bem-vindo"}
          </span>
          {profile ? (
            <span className="flex items-center gap-3">
              {profile.role !== "client" && (
                <Link href="/admin" className="text-[13px] font-semibold text-brand lg:hidden">
                  Painel
                </Link>
              )}
              <NotificationBell className="lg:hidden" />
            </span>
          ) : (
            <Link href="/login" className="text-[13px] font-semibold text-brand">
              Entrar
            </Link>
          )}
        </div>

        <h1 className="font-display relative m-0 mt-6 text-[64px] leading-[0.86] lg:text-[104px]">
          {(() => {
            const [first, second, ...rest] = shop.name.toUpperCase().split(" ");
            return (
              <>
                {first}
                <br />
                {second && <span className="text-brand">{second}</span>} {rest.join(" ")}
              </>
            );
          })()}
        </h1>

        <div className="relative mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
          {d.status && (
            <span className="flex items-center gap-1.5 font-semibold">
              <span className={`h-2 w-2 rounded-full ${d.status.open ? "bg-ok" : "bg-muted"}`} />
              {d.status.label}
            </span>
          )}
          {d.totalReviews > 0 && (
            <span className="flex items-center gap-1 text-muted">
              <StarIcon size={14} className="fill-brand text-brand" />
              <b className="text-bone">{rating1(d.avg)}</b> ({d.totalReviews})
            </span>
          )}
        </div>

        <div className="relative mt-6 flex gap-2 lg:max-w-[480px]">
          <Link href="/agendar" className="btn-primary flex-1">
            <PlusIcon size={20} />
            Agendar horário
          </Link>
          {d.waUrl && (
            <a
              href={d.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              className="flex h-14 w-14 items-center justify-center rounded-2xl border-[1.5px] border-line-2 text-bone"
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
              className="flex h-14 w-14 items-center justify-center rounded-2xl border-[1.5px] border-line-2 text-bone"
            >
              <MapPinIcon size={22} />
            </a>
          )}
        </div>
      </section>

      <div className="flex flex-col gap-8 px-5 lg:mt-8">
        {profile && <PushBanner />}

        {/* Próximo horário: faixa tipo "ingresso" */}
        {nextAppt && (
          <Link
            href="/meus-agendamentos"
            className="flex items-stretch overflow-hidden rounded-2xl bg-brand text-ink lg:max-w-[560px]"
          >
            <span className="flex w-[92px] shrink-0 flex-col items-center justify-center border-r-2 border-dashed border-ink/25 py-3">
              <span className="text-[11px] font-bold uppercase">{dayLabel(nextAppt.starts_at, tz)}</span>
              <span className="font-display text-[34px] leading-none">
                {formatTime(new Date(nextAppt.starts_at), tz)}
              </span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
              <span className="eyebrow">SEU PRÓXIMO HORÁRIO</span>
              <span className="truncate text-[15px] font-bold">
                {nextAppt.services_label ?? nextAppt.services?.name}
              </span>
              <span className="truncate text-[13px] font-medium">com {nextAppt.barbers?.name}</span>
            </span>
            <span className="flex items-center pr-3">
              <NextIcon size={20} />
            </span>
          </Link>
        )}

        {/* Serviços em fotos grandes */}
        <section className="flex flex-col gap-3">
          <Title title="SERVIÇOS" href="/agendar" link="Ver todos" />
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
            {d.services.slice(0, 4).map((s) => (
              <Link
                key={s.id}
                href={`/agendar?servico=${s.id}`}
                className="relative aspect-[4/5] overflow-hidden rounded-[20px] bg-card"
              >
                {s.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.photo_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-brand">
                    <ScissorsIcon size={40} />
                  </span>
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <span className="absolute right-2.5 top-2.5 rounded-full bg-brand px-2.5 py-1 text-[13px] font-bold text-ink">
                  {formatPrice(s.price_cents)}
                </span>
                <span className="absolute inset-x-3 bottom-3 flex flex-col">
                  <span className="font-display text-[26px] leading-none">{s.name}</span>
                  <span className="text-xs text-[#d4d4d4]">{formatDuration(s.duration_minutes)}</span>
                </span>
              </Link>
            ))}
          </div>
          {d.services.length > 4 && (
            <Link href="/agendar" className="btn-ghost w-full lg:w-auto lg:self-start">
              Ver os {d.services.length} serviços
            </Link>
          )}
        </section>

        {/* Equipe em círculos, estilo "stories" */}
        {!!d.barbers.length && (
          <section id="equipe" className="flex scroll-mt-6 flex-col gap-3">
            <Title title="ESCOLHA SEU BARBEIRO" />
            {/* até 4: centralizados na linha; mais de 4: carrossel */}
            <div
              className={
                d.barbers.length <= 4
                  ? "flex justify-center gap-2 lg:gap-8"
                  : "-mx-5 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:justify-center lg:gap-8 lg:overflow-visible lg:px-0"
              }
            >
              {d.barbers.map((b) => (
                <Link
                  key={b.id}
                  href={`/agendar?barbeiro=${b.id}`}
                  className={`flex snap-start flex-col items-center gap-1.5 text-center lg:w-[112px] lg:max-w-none lg:flex-none ${
                    d.barbers.length <= 4 ? "min-w-0 max-w-[90px] flex-1" : "w-[80px] shrink-0"
                  }`}
                >
                  {/* a foto ocupa a largura toda do item (fica maior quando sobra espaço) */}
                  <span className="aspect-square w-full rounded-full bg-gradient-to-tr from-brand to-[#ff9f00] p-[2.5px]">
                    <span className="block h-full w-full rounded-full bg-ink p-[2.5px]">
                      <Avatar name={b.name} size={80} src={b.photo_url} className="!h-full !w-full" />
                    </span>
                  </span>
                  <span className="w-full truncate text-sm font-bold">{firstName(b.name)}</span>
                  {b.rating && (
                    <span className="-mt-1 flex items-center gap-0.5 text-xs text-muted">
                      <StarIcon size={12} className="fill-brand text-brand" />
                      {rating1(Number(b.rating.average))}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}

        {!!d.products.length && (
          <section className="flex flex-col gap-3">
            <Title title="PRODUTOS" href="/produtos" link="Ver vitrine" />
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
      <h2 className="font-display m-0 text-[26px]">{title}</h2>
      {href && link && (
        <Link href={href} className="text-[13px] font-semibold text-brand">
          {link}
        </Link>
      )}
    </div>
  );
}
