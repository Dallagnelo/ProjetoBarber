import Link from "next/link";
import { Suspense } from "react";
import { BackIcon, BagIcon, BellIcon, CalendarIcon, ChartIcon, HomeIcon, PlusIcon, UserIcon } from "./icons";
import { LogoMark } from "./ui";
import { getSession } from "@/lib/auth";

const NAV = [
  { key: "inicio", href: "/", label: "Início", Icon: HomeIcon },
  { key: "agenda", href: "/meus-agendamentos", label: "Agenda", Icon: CalendarIcon },
  { key: "produtos", href: "/produtos", label: "Produtos", Icon: BagIcon },
  { key: "perfil", href: "/perfil", label: "Perfil", Icon: UserIcon },
] as const;
type NavKey = (typeof NAV)[number]["key"];

/** Navegacao inferior (celular): 4 abas e botao central flutuante para agendar */
export function BottomNav({ active }: { active?: NavKey }) {
  const tab = ({ key, href, label, Icon }: (typeof NAV)[number]) => (
    <Link
      key={key}
      href={href}
      aria-current={active === key ? "page" : undefined}
      className={`relative flex h-full flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
        active === key ? "font-bold text-brand" : "font-medium text-muted hover:text-bone"
      }`}
    >
      {active === key && (
        <span aria-hidden="true" className="absolute top-0 h-[3px] w-8 rounded-b-full bg-brand" />
      )}
      <Icon />
      {label}
    </Link>
  );
  return (
    <nav
      aria-label="Navegação principal"
      className="sticky bottom-0 z-30 border-t border-line bg-ink-2/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <div className="grid h-[68px] grid-cols-5 items-stretch">
        {NAV.slice(0, 2).map(tab)}
        <div className="relative flex justify-center">
          <Link
            href="/agendar"
            aria-label="Agendar horário"
            className="absolute -top-7 flex flex-col items-center gap-1.5"
          >
            <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-brand text-ink shadow-[0_8px_24px_rgba(255,199,0,0.35)] ring-[5px] ring-ink transition-transform active:scale-95">
              <PlusIcon size={28} strokeWidth={2.8} />
            </span>
            <span className="text-[11px] font-bold text-brand">Agendar</span>
          </Link>
        </div>
        {NAV.slice(2).map(tab)}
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
