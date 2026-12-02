import Link from "next/link";
import { Suspense } from "react";
import { BackIcon, BagIcon, BellIcon, CalendarIcon, CalendarPlusIcon, ChartIcon, HomeIcon, UserIcon } from "./icons";
import { LogoMark } from "./ui";
import { getSession } from "@/lib/auth";

const NAV = [
  { key: "inicio", href: "/", label: "Início", Icon: HomeIcon },
  { key: "agenda", href: "/meus-agendamentos", label: "Horários", Icon: CalendarIcon },
  { key: "produtos", href: "/produtos", label: "Produtos", Icon: BagIcon },
  { key: "perfil", href: "/perfil", label: "Perfil", Icon: UserIcon },
] as const;
type NavKey = (typeof NAV)[number]["key"];

/**
 * Navegacao inferior (celular): pilula de vidro flutuante com 4 abas
 * e botao redondo amarelo de agendar ao lado (opcao A, 2026-12-02).
 */
export function BottomNav({ active }: { active?: NavKey }) {
  return (
    <nav
      aria-label="Navegação principal"
      className="pointer-events-none sticky bottom-0 z-30 px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-2 lg:hidden"
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -top-10 bg-gradient-to-t from-black/85 via-black/50 to-transparent"
      />
      <div className="relative flex items-center gap-2.5">
        <div className="pointer-events-auto grid h-16 flex-1 grid-cols-4 rounded-full border border-white/[0.13] bg-[rgba(28,28,28,0.55)] p-[5px] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-[22px] backdrop-saturate-[1.7]">
          {NAV.map(({ key, href, label, Icon }) => {
            const on = active === key;
            return (
              <Link
                key={key}
                href={href}
                aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-[3px] rounded-full text-[10.5px] transition-colors ${
                  on ? "bg-white/[0.14] font-bold text-white" : "font-semibold text-white/60 hover:text-white"
                }`}
              >
                <Icon size={22} className={on ? "text-brand" : undefined} />
                {label}
              </Link>
            );
          })}
        </div>
        <Link
          href="/agendar"
          aria-label="Agendar horário"
          className="pointer-events-auto flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand text-ink shadow-[0_10px_28px_rgba(255,199,0,0.35),inset_0_1px_0_rgba(255,255,255,0.5)] transition-transform hover:bg-brand-hover active:scale-95"
        >
          <CalendarPlusIcon size={26} />
        </Link>
      </div>
    </nav>
  );
}

/** Link para o painel, visivel so para admin e barbeiro */
async function StaffLink() {
  const { profile } = await getSession();
  if (!profile || profile.role === "client") return null;
  return (
    <Link
      href="/admin"
      className="flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium text-[#CFC7B8] hover:bg-card"
    >
      <ChartIcon size={18} />
      Painel
    </Link>
  );
}

/** Barra superior (computador) */
export function TopNav({ active }: { active?: NavKey }) {
  return (
    <header className="sticky top-0 z-20 hidden border-b border-line bg-ink/95 backdrop-blur lg:block">
      <div className="mx-auto flex h-[72px] w-full max-w-6xl items-center justify-between gap-6 px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoMark />
          <span className="font-display text-[28px] tracking-[1px]">BALTAZAR</span>
        </Link>
        <nav aria-label="Navegação principal" className="flex items-center gap-1">
          {NAV.map(({ key, href, label, Icon }) => (
            <Link
              key={key}
              href={href}
              aria-current={active === key ? "page" : undefined}
              className={`flex h-11 items-center gap-2 rounded-xl px-4 text-sm ${
                active === key ? "bg-card font-bold text-brand" : "font-medium text-[#CFC7B8] hover:bg-card"
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
          <Suspense fallback={null}>
            <StaffLink />
          </Suspense>
          <NotificationBell className="ml-2" />
          <Link href="/agendar" className="btn-primary-sm ml-3">
            Agendar horário
          </Link>
        </nav>
      </div>
    </header>
  );
}

/**
 * Estrutura das telas do cliente: coluna de celular no telefone e
 * layout de computador (barra superior e conteudo largo) em telas grandes.
 */
export function MobileShell({
  children,
  active,
  size = "wide",
}: {
  children: React.ReactNode;
  active?: NavKey;
  size?: "wide" | "medium" | "narrow";
}) {
  const max = { wide: "lg:max-w-6xl", medium: "lg:max-w-3xl", narrow: "lg:max-w-md" }[size];
  return (
    <div className="flex min-h-dvh flex-col">
      <TopNav active={active} />
      <div className={`mx-auto flex w-full max-w-md flex-1 flex-col ${max} lg:px-3 lg:py-6`}>{children}</div>
    </div>
  );
}

/** Sininho com o numero de avisos nao lidos (so para quem esta logado) */
export function NotificationBell({ className = "" }: { className?: string }) {
  return (
    <Suspense fallback={null}>
      <Bell className={className} />
    </Suspense>
  );
}

async function Bell({ className }: { className: string }) {
  const { supabase, userId } = await getSession();
  if (!userId) return null;
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .neq("kind", "review") // avaliacoes foram removidas do app
    .is("read_at", null);
  const n = count ?? 0;
  return (
    <Link
      href="/notificacoes"
      aria-label={n ? `Notificações, ${n} não lidas` : "Notificações"}
      className={`relative flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card text-bone hover:border-line-2 ${className}`}
    >
      <BellIcon size={20} />
      {n > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-ink ring-2 ring-ink">
          {n > 9 ? "9+" : n}
        </span>
      )}
    </Link>
  );
}

/**
 * Topo das telas do cliente no celular: titulo pequeno, voltar (opcional) e o sininho.
 * No computador o sininho ja fica na barra superior, entao aqui ele some.
 */
export function PageHeader({
  title,
  backHref,
  bell = true,
  children,
}: {
  title: React.ReactNode;
  backHref?: string;
  bell?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex min-h-11 items-center gap-3">
      {backHref && (
        <Link
          href={backHref}
          aria-label="Voltar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-card"
        >
          <BackIcon size={20} />
        </Link>
      )}
      <h1 className="m-0 min-w-0 flex-1 truncate text-xl font-bold">{title}</h1>
      {children}
      {bell && <NotificationBell className="lg:hidden" />}
    </header>
  );
}
