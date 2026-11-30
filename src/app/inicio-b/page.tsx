import Link from "next/link";
import { Suspense } from "react";
import { Avatar, LogoMark, ServiceThumb } from "@/components/ui";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { ChatIcon, ClockIcon, MapPinIcon, NextIcon, ScissorsIcon, StarIcon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { PageSkeleton } from "@/components/skeleton";
import { firstName, formatPrice } from "@/lib/format";
import { formatTime } from "@/lib/time";
import { dayLabel, loadHome, rating1 } from "../_inicio/data";

// Proposta B — "Rápido": jeito de app, tudo a um toque (serviços em atalhos, barbeiros em lista).
export default function HomeB() {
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
    <main className="flex flex-1 flex-col gap-6 px-5 pb-6 pt-5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LogoMark size={40} />
          <span className="flex flex-col">
            <span className="text-xl font-extrabold leading-tight">
              {profile ? `Olá, ${firstName(profile.full_name) || "cliente"} 👋` : "Olá! 👋"}
            </span>
            <span className="text-[13px] text-muted">{shop.name}</span>
          </span>
        </div>
        {profile ? (
          <NotificationBell />
        ) : (
          <Link href="/login" className="text-[13px] font-semibold text-brand">
            Entrar
          </Link>
        )}
      </header>

      {/* Chamada principal: parece um campo de busca */}
      <Link
        href="/agendar"
        className="flex h-[60px] items-center gap-3 rounded-2xl border-[1.5px] border-brand bg-brand-tint px-4"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-ink">
          <ScissorsIcon size={18} />
        </span>
        <span className="flex-1 text-[15px] font-semibold">O que vamos fazer hoje?</span>
        <NextIcon size={20} className="text-brand" />
      </Link>

      {/* Atalhos de serviço */}
      <div className="-mx-5 -mt-2 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {d.services.map((s) => (
          <Link
            key={s.id}
            href={`/agendar?servico=${s.id}`}
            className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-card py-1.5 pl-1.5 pr-3.5"
          >
            <ServiceThumb src={s.photo_url} size={32} className="!rounded-full" />
            <span className="text-[13px] font-semibold">{s.name}</span>
            <span className="text-[13px] font-bold text-brand">{formatPrice(s.price_cents)}</span>
          </Link>
        ))}
      </div>

      {/* Próximo horário */}
      {nextAppt ? (
        <section className="card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <span className="eyebrow text-muted">SEU PRÓXIMO HORÁRIO</span>
            <span className="rounded-full bg-ok-tint px-2.5 py-0.5 text-xs font-bold text-ok">Confirmado</span>
          </div>
          <div className="flex items-center gap-3.5">
            <span className="flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl bg-brand text-ink">
              <span className="text-[10px] font-bold uppercase">{dayLabel(nextAppt.starts_at, tz)}</span>
              <span className="font-display text-[28px] leading-none">
                {formatTime(new Date(nextAppt.starts_at), tz)}
              </span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-base font-bold">
                {nextAppt.services_label ?? nextAppt.services?.name}
              </span>
              <span className="flex items-center gap-1.5 text-[13px] text-muted">
                <Avatar name={nextAppt.barbers?.name ?? "?"} src={nextAppt.barbers?.photo_url} size={20} />
                com {nextAppt.barbers?.name}
              </span>
            </span>
          </div>
          <div className="flex gap-2">
            <Link href="/meus-agendamentos" className="btn-ghost flex-1">
              Detalhes
            </Link>
            <Link href={`/agendar?remarcar=${nextAppt.id}`} className="btn-ghost flex-1">
              Remarcar
            </Link>
          </div>
        </section>
      ) : null}

      {/* Barbeiros em lista */}
      {!!d.barbers.length && (
        <section id="equipe" className="flex scroll-mt-6 flex-col gap-2.5">
          <Title title="Barbeiros" />
          <div className="card divide-y divide-line">
            {d.barbers.map((b) => (
              <div key={b.id} className="flex items-center gap-3 p-3">
                <Avatar name={b.name} size={48} src={b.photo_url} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-bold">{b.name}</span>
                  <span className="flex items-center gap-1 text-xs text-muted">
                    {b.rating ? (
                      <>
                        <StarIcon size={12} className="fill-brand text-brand" />
                        <b className="text-bone">{rating1(Number(b.rating.average))}</b> · {b.rating.total}{" "}
                        avaliações
                      </>
                    ) : (
                      "Novo na equipe"
                    )}
                  </span>
                </span>
                <Link href={`/agendar?barbeiro=${b.id}`} className="btn-primary-sm !h-9 !px-3.5 !text-[13px]">
                  Agendar
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Informações da barbearia */}
      <section className="flex flex-col gap-2.5">
        <Title title="A barbearia" />
        <div className="card divide-y divide-line">
          {d.status && (
            <InfoRow
              icon={<ClockIcon size={18} />}
              title={d.status.label}
              dot={d.status.open ? "bg-ok" : "bg-muted"}
            />
          )}
          {d.totalReviews > 0 && (
            <InfoRow
              icon={<StarIcon size={18} className="fill-brand" />}
              title={`${rating1(d.avg)} de média`}
              sub={`${d.totalReviews} avaliações de clientes`}
            />
          )}
          {shop.address && <InfoRow icon={<MapPinIcon size={18} />} title={shop.address} sub="Abrir no mapa" href={d.mapsUrl} />}
          {d.waUrl && <InfoRow icon={<ChatIcon size={18} />} title="WhatsApp" sub="Tirar uma dúvida" href={d.waUrl} />}
        </div>
      </section>

      {!!d.products.length && (
        <section className="flex flex-col gap-2.5">
          <Title title="Produtos" href="/produtos" link="Ver todos" />
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-5">
            {d.products.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} shopPhone={shop.phone} />
            ))}
          </div>
        </section>
      )}

    </main>
  );
}

function Title({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 className="m-0 text-lg font-extrabold">{title}</h2>
      {href && link && (
        <Link href={href} className="text-[13px] font-semibold text-brand">
          {link}
        </Link>
      )}
    </div>
  );
}

function InfoRow({
  icon,
  title,
  sub,
  href,
  dot,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  href?: string | null;
  dot?: string;
}) {
  const inner = (
    <>
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand">
        {icon}
        {dot && <span className={`absolute right-1 top-1 h-2 w-2 rounded-full ${dot}`} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">{title}</span>
        {sub && <span className="text-xs text-muted">{sub}</span>}
      </span>
      {href && <NextIcon size={18} className="text-faint" />}
    </>
  );
  const cls = "flex items-center gap-3 p-3";
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {inner}
    </a>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
