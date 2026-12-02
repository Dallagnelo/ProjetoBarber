import Link from "next/link";
import { BackIcon, ScissorsIcon } from "./icons";
import { initials } from "@/lib/format";
import type { Enums } from "@/lib/supabase/database.types";

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/logo-mark.png"
      alt="Baltazar Barber Studio"
      width={size}
      height={size}
      className="shrink-0 rounded-xl border border-line bg-black object-cover"
      style={{ width: size, height: size }}
    />
  );
}

export function Avatar({
  name,
  size = 52,
  active = false,
  className = "",
  src,
}: {
  name: string;
  size?: number;
  active?: boolean;
  className?: string;
  /** foto (quando houver); sem foto mostra as iniciais */
  src?: string | null;
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        loading="lazy"
        className={`shrink-0 rounded-full bg-line object-cover ${active ? "ring-2 ring-brand" : ""} ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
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

/** Foto do servico (quadrado arredondado); sem foto mostra a tesoura */
export function ServiceThumb({ src, size = 44, className = "" }: { src?: string | null; size?: number; className?: string }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        loading="lazy"
        className={`shrink-0 rounded-xl bg-line object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl bg-card-2 text-brand ${className}`}
      style={{ width: size, height: size }}
    >
      <ScissorsIcon size={Math.round(size * 0.45)} />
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
      <h1 className="m-0 text-[32px] font-bold leading-[1.05] tracking-[-0.02em]">{title}</h1>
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

/**
 * Comanda: canhoto com o dia (picotado) e o corpo com o atendimento.
 * `hero` deixa o canhoto amarelo (proximo horario).
 */
export function Ticket({
  ymd,
  top,
  month,
  hero = false,
  className = "",
  children,
}: {
  ymd: string;
  top: string;
  month: string;
  hero?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`ticket ${hero ? "ticket-hero" : ""} ${className}`}>
      <div className="ticket-stub">
        <span className={`text-xs font-bold ${hero ? "text-ink/60" : "text-muted"}`}>{top}</span>
        <span className="font-display mt-1 text-[50px] leading-[0.9]">{ymd.slice(8, 10)}</span>
        <span className={`font-display text-xl leading-tight ${hero ? "" : "text-brass"}`}>{month}</span>
      </div>
      <div className="ticket-body">{children}</div>
    </div>
  );
}
