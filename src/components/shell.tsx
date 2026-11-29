import Link from "next/link";
import { Suspense } from "react";
import { BagIcon, CalendarIcon, ChartIcon, HomeIcon, UserIcon } from "./icons";
import { LogoMark } from "./ui";
import { getSession } from "@/lib/auth";

const NAV = [
  { key: "inicio", href: "/", label: "Início", Icon: HomeIcon },
  { key: "agenda", href: "/meus-agendamentos", label: "Agenda", Icon: CalendarIcon },
  { key: "produtos", href: "/produtos", label: "Produtos", Icon: BagIcon },
  { key: "perfil", href: "/perfil", label: "Perfil", Icon: UserIcon },
] as const;
type NavKey = (typeof NAV)[number]["key"];

/** Navegacao inferior (celular) */
export function BottomNav({ active }: { active: NavKey }) {
  return (
    <nav
      aria-label="Navegação principal"
      className="sticky bottom-0 flex h-[76px] items-center justify-around border-t border-line bg-ink-2 pb-2 lg:hidden"
    >
      {NAV.map(({ key, href, label, Icon }) => (
        <Link
          key={key}
          href={href}
          aria-current={active === key ? "page" : undefined}
          className={`flex min-w-16 flex-col items-center gap-1 text-[11px] ${
            active === key ? "font-bold text-brand" : "font-medium text-muted"
          }`}
        >
          <Icon />
          {label}
        </Link>
      ))}
      <Suspense fallback={null}>
        <StaffLink variant="bottom" />
      </Suspense>
    </nav>
  );
}

/** Link para o painel, visivel so para admin e barbeiro */
async function StaffLink({ variant }: { variant: "top" | "bottom" }) {
  const { profile } = await getSession();
  if (!profile || profile.role === "client") return null;
  if (variant === "bottom") {
    return (
      <Link href="/admin" className="flex min-w-16 flex-col items-center gap-1 text-[11px] font-medium text-muted">
        <ChartIcon />
        Painel
      </Link>
    );
  }
  return (
    <Link
      href="/admin"
      className="flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium text-[#C4C4C4] hover:bg-card"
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
          <span className="font-display text-[28px] tracking-[1px]">APPBARBER</span>
        </Link>
        <nav aria-label="Navegação principal" className="flex items-center gap-1">
          {NAV.map(({ key, href, label, Icon }) => (
            <Link
              key={key}
              href={href}
              aria-current={active === key ? "page" : undefined}
              className={`flex h-11 items-center gap-2 rounded-xl px-4 text-sm ${
                active === key ? "bg-card font-bold text-brand" : "font-medium text-[#C4C4C4] hover:bg-card"
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
          <Suspense fallback={null}>
            <StaffLink variant="top" />
          </Suspense>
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
