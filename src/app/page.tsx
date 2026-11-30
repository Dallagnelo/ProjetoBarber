import Link from "next/link";
import { Suspense } from "react";
import { Avatar, LogoMark } from "@/components/ui";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { ChatIcon, MapPinIcon, NextIcon, PlusIcon, ScissorsIcon, StarIcon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { PushBanner } from "@/components/push";
import { getSession, getShop } from "@/lib/auth";
import { firstName, formatDuration, formatPrice, whatsappLink } from "@/lib/format";
import { addDays, formatTime, minutesInTz, shortDate, timeToMinutes, weekday, ymdInTz } from "@/lib/time";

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

  const [{ data: services }, nextAppt, { data: products }, { data: barbers }, { data: hours }, { data: ratings }] =
    await Promise.all([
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
          "id, name, description, category_id, price_cents, image_path, in_stock, track_stock, stock_qty, product_categories(name)",
        )
        .eq("active", true)
        .eq("in_stock", true)
        .order("sort_order")
        .order("name")
        .limit(6),
      supabase.from("barbers").select("id, name, photo_url").eq("active", true).order("name"),
      supabase.from("working_hours").select("weekday, start_time, end_time, barbers!inner(active)").eq("barbers.active", true),
      supabase.rpc("barber_ratings"),
    ]);

  const status = openStatus(hours ?? [], tz);
  const ratingList = ratings ?? [];
  const totalReviews = ratingList.reduce((n, r) => n + r.total, 0);
  const avg = totalReviews
    ? ratingList.reduce((n, r) => n + Number(r.average) * r.total, 0) / totalReviews
    : 0;
  const mapsUrl = shop.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}`
    : null;
  const waUrl = shop.phone ? whatsappLink(shop.phone, "Olá! Vim pelo app da barbearia.") : null;

  return (
    <main className="flex flex-1 flex-col gap-7 px-5 pb-6 pt-7 lg:gap-8 lg:pt-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="lg:hidden">
            <LogoMark size={44} />
          </span>
          <div className="flex flex-col">
            <span className="text-[13px] text-muted">{profile ? "Bem-vindo de volta" : "Bem-vindo à"}</span>
            <span className="text-lg font-bold leading-tight lg:text-2xl">
              {profile ? `Olá, ${firstName(profile.full_name) || "cliente"}` : shop.name}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {profile && profile.role !== "client" ? (
            <Link href="/admin" className="text-[13px] font-semibold text-brand">
              Painel
            </Link>
          ) : !profile ? (
            <Link href="/login" className="text-[13px] font-semibold text-brand">
              Entrar
            </Link>
          ) : null}
          {profile && <NotificationBell className="lg:hidden" />}
        </div>
      </header>

      {profile && <PushBanner />}

      <div className="grid gap-7 lg:grid-cols-2 lg:items-start lg:gap-8">
        <div className="flex flex-col gap-3">
          {nextAppt ? (
            <section className="relative flex flex-col gap-4 overflow-hidden rounded-3xl bg-brand p-5 text-ink lg:p-8">
              <div className="flex items-center justify-between">
                <span className="eyebrow">SEU PRÓXIMO HORÁRIO</span>
                <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-bold text-brand">Confirmado</span>
              </div>
              <div>
                <div className="font-display text-[56px] leading-[0.9] lg:text-[80px]">
                  {formatTime(new Date(nextAppt.starts_at), tz)}
                </div>
                <div className="mt-1 text-[15px] font-bold capitalize">
                  {shortDate(ymdInTz(new Date(nextAppt.starts_at), tz))}
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl bg-ink/10 px-3.5 py-3 text-sm font-semibold">
                <ScissorsIcon size={18} />
                <span className="min-w-0 flex-1 truncate">
                  {nextAppt.services_label ?? nextAppt.services?.name} com {nextAppt.barbers?.name}
                </span>
              </div>
              <div className="relative flex gap-2">
                <Link
                  href="/meus-agendamentos"
                  className="flex h-12 flex-1 items-center justify-center rounded-xl bg-ink text-sm font-bold text-brand"
                >
                  Ver detalhes
                </Link>
                <Link
                  href={`/agendar?remarcar=${nextAppt.id}`}
                  className="flex h-12 flex-1 items-center justify-center rounded-xl border-[1.5px] border-ink text-sm font-bold"
                >
                  Remarcar
                </Link>
              </div>
            </section>
          ) : (
            <section className="relative flex flex-col gap-4 overflow-hidden rounded-3xl bg-brand p-5 text-ink lg:p-8">
              {status && (
                <span className="flex items-center gap-2 self-start rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-bone">
                  <span className={`h-2 w-2 rounded-full ${status.open ? "bg-ok" : "bg-muted"}`} />
                  {status.label}
                </span>
              )}
              <div className="font-display text-[56px] leading-[0.9] lg:text-[88px]">
                SEU HORÁRIO.
                <br />
                SEU ESTILO.
              </div>
              <p className="relative m-0 max-w-[260px] text-sm font-medium">
                Escolha o serviço, o barbeiro e o horário em menos de um minuto.
              </p>
              <Link
                href="/agendar"
                className="relative mt-1 flex h-13 items-center justify-center gap-2 rounded-2xl bg-ink text-[15px] font-bold text-brand lg:self-start lg:px-8"
              >
                <PlusIcon size={18} />
                Agendar horário
              </Link>
            </section>
          )}

          <div className="grid grid-cols-3 gap-2">
            <InfoTile
              href="#equipe"
              icon={<StarIcon size={18} className="fill-brand text-brand" />}
              title={totalReviews ? avg.toFixed(1).replace(".", ",") : "Nova"}
              sub={totalReviews ? `${totalReviews} ${totalReviews === 1 ? "avaliação" : "avaliações"}` : "no app"}
            />
            <InfoTile
              href={mapsUrl}
              icon={<MapPinIcon size={18} className="text-brand" />}
              title="Endereço"
              sub="Ver no mapa"
            />
            <InfoTile
              href={waUrl}
              icon={<ChatIcon size={18} className="text-brand" />}
              title="WhatsApp"
              sub="Chamar agora"
            />
          </div>
        </div>

        <section className="flex flex-col gap-3">
          <SectionTitle title="SERVIÇOS" href="/agendar" link="Agendar" />
          {services?.length ? (
            <div className="flex flex-col gap-2">
              {services.slice(0, 5).map((s) => (
                <Link
                  key={s.id}
                  href={`/agendar?servico=${s.id}`}
                  className="card flex items-center gap-3.5 p-3.5 transition-colors hover:border-line-2"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand">
                    <ScissorsIcon size={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px] font-bold">{s.name}</span>
                    <span className="text-[13px] text-muted">{formatDuration(s.duration_minutes)}</span>
                  </span>
                  <span className="text-base font-bold text-brand">{formatPrice(s.price_cents)}</span>
                  <NextIcon size={18} className="text-faint" />
                </Link>
              ))}
            </div>
          ) : (
            <p className="card p-4 text-sm text-muted">Nenhum serviço cadastrado ainda.</p>
          )}
        </section>
      </div>

      {!!barbers?.length && (
        <section id="equipe" className="flex scroll-mt-6 flex-col gap-3">
          <SectionTitle title="NOSSA EQUIPE" />
          <div className="-mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
            {barbers.map((b) => {
              const r = ratingList.find((x) => x.barber_id === b.id);
              return (
                <Link
                  key={b.id}
                  href={`/agendar?barbeiro=${b.id}`}
                  className="card flex w-[136px] shrink-0 snap-start flex-col items-center gap-2 p-4 text-center transition-colors hover:border-line-2"
                >
                  {b.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.photo_url} alt="" className="h-16 w-16 rounded-full object-cover" />
                  ) : (
                    <Avatar name={b.name} size={64} />
                  )}
                  <span className="line-clamp-2 text-sm font-bold leading-tight">{b.name}</span>
                  <span className="flex items-center gap-1 text-xs text-muted">
                    {r ? (
                      <>
                        <StarIcon size={13} className="fill-brand text-brand" />
                        <b className="text-bone">{Number(r.average).toFixed(1).replace(".", ",")}</b>
                        <span>({r.total})</span>
                      </>
                    ) : (
                      "Agendar"
                    )}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {!!products?.length && (
        <section className="flex flex-col gap-3">
          <SectionTitle title="PRODUTOS" href="/produtos" link="Ver vitrine" />
          <div className="-mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:px-0">
            {products.map((p) => (
              <div key={p.id} className="flex w-[46%] shrink-0 snap-start lg:w-auto">
                <ProductCard
                  product={{ ...p, category: p.product_categories?.name ?? null }}
                  shopPhone={shop.phone}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function SectionTitle({ title, href, link }: { title: string; href?: string; link?: string }) {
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

function InfoTile({
  href,
  icon,
  title,
  sub,
}: {
  href: string | null;
  icon: React.ReactNode;
  title: string;
  sub: string;
}) {
  const inner = (
    <>
      {icon}
      <span className="mt-1 text-sm font-bold leading-tight">{title}</span>
      <span className="line-clamp-1 text-[11px] text-muted">{sub}</span>
    </>
  );
  const cls = "card flex min-w-0 flex-col items-start gap-0.5 p-3 transition-colors hover:border-line-2";
  if (!href) return <div className={cls}>{inner}</div>;
  const external = href.startsWith("http");
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {inner}
    </a>
  ) : (
    <a href={href} className={cls}>
      {inner}
    </a>
  );
}

const WEEKDAY_ABBR = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function hourLabel(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

// Junta os horários de todos os barbeiros e diz se a barbearia está aberta agora.
function openStatus(rows: { weekday: number; start_time: string; end_time: string }[], tz: string) {
  if (!rows.length) return null;
  const byDay = (wd: number) => {
    const list = rows
      .filter((r) => r.weekday === wd)
      .map((r) => [timeToMinutes(r.start_time), timeToMinutes(r.end_time)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const [s, e] of list) {
      const last = merged[merged.length - 1];
      if (last && s <= last[1]) last[1] = Math.max(last[1], e);
      else merged.push([s, e]);
    }
    return merged;
  };
  const now = new Date();
  const today = ymdInTz(now, tz);
  const mins = minutesInTz(now, tz);
  const todays = byDay(weekday(today));
  const current = todays.find(([s, e]) => mins >= s && mins < e);
  if (current) return { open: true, label: `Aberto agora · até ${hourLabel(current[1])}` };
  const later = todays.find(([s]) => s > mins);
  if (later) return { open: false, label: `Fechado · abre às ${hourLabel(later[0])}` };
  for (let i = 1; i <= 7; i++) {
    const day = addDays(today, i);
    const first = byDay(weekday(day))[0];
    if (first) {
      const when = i === 1 ? "amanhã" : WEEKDAY_ABBR[weekday(day)];
      return { open: false, label: `Fechado · abre ${when} às ${hourLabel(first[0])}` };
    }
  }
  return null;
}
