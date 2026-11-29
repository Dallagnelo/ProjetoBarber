import Link from "next/link";
import { BackIcon, CalendarIcon, HomeIcon, ScissorsIcon, UserIcon } from "./icons";
import { initials } from "@/lib/format";
import type { Enums } from "@/lib/supabase/database.types";

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-xl bg-brand text-ink"
      style={{ width: size, height: size }}
    >
      <ScissorsIcon size={Math.round(size * 0.55)} />
    </span>
  );
}

export function Avatar({
  name,
  size = 52,
  active = false,
  className = "",
}: {
  name: string;
  size?: number;
  active?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`font-display flex shrink-0 items-center justify-center rounded-full ${
        active ? "bg-brand text-ink" : "bg-line text-bone"
      } ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.46) }}
    >
      {initials(name)}
    </span>
  );
}

export function StepHeader({
  step,
  total = 4,
  backHref,
  title,
}: {
  step: number;
  total?: number;
  backHref: string;
  title: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link
          href={backHref}
          aria-label="Voltar"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
        >
          <BackIcon size={20} />
        </Link>
        <span className="text-[13px] font-semibold text-muted">
          Passo {step} de {total}
        </span>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1 rounded-sm ${i < step ? "bg-brand" : "bg-line"}`} />
        ))}
      </div>
      <h1 className="font-display m-0 text-[44px] leading-[0.95]">{title}</h1>
    </header>
  );
}

export function StatusPill({ status }: { status: Enums<"appointment_status"> }) {
  const map = {
    scheduled: { label: "Confirmado", cls: "bg-ok-tint text-ok", dot: "bg-ok" },
    completed: { label: "Atendido", cls: "bg-line text-bone", dot: "bg-bone" },
    cancelled: { label: "Cancelado", cls: "bg-bad-tint text-bad", dot: "bg-bad" },
    no_show: { label: "Faltou", cls: "bg-bad-tint text-bad", dot: "bg-bad" },
  }[status];
  return (
    <span
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${map.cls}`}
    >
      <span className={`h-2 w-2 rounded-full ${map.dot}`} />
      {map.label}
    </span>
  );
}

export function Alert({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-xl p-3 text-sm font-medium ${
        kind === "error" ? "bg-bad-tint text-bad" : "bg-ok-tint text-ok"
      }`}
    >
      {children}
    </p>
  );
}

export function BottomNav({ active }: { active: "inicio" | "agenda" | "perfil" }) {
  const items = [
    { key: "inicio", href: "/", label: "Início", Icon: HomeIcon },
    { key: "agenda", href: "/meus-agendamentos", label: "Agenda", Icon: CalendarIcon },
    { key: "perfil", href: "/perfil", label: "Perfil", Icon: UserIcon },
  ] as const;
  return (
    <nav
      aria-label="Navegação principal"
      className="sticky bottom-0 flex h-[76px] items-center justify-around border-t border-line bg-ink-2 pb-2"
    >
      {items.map(({ key, href, label, Icon }) => (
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
    </nav>
  );
}

/** Coluna central de largura de celular usada nas telas do cliente */
export function MobileShell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">{children}</div>;
}
