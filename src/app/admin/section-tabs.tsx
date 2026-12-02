import Link from "next/link";

/** Grupos do menu do painel: cada item do menu junta telas que ficam em abas no topo */
const GROUPS = {
  produtos: [
    ["/admin/produtos", "Produtos"],
    ["/admin/estoque", "Estoque"],
    ["/admin/pedidos", "Pedidos"],
  ],
  divulgar: [
    ["/admin/divulgar", "Link e QR code"],
    ["/admin/notificacoes", "Avisos no app"],
  ],
} as const;

export function SectionTabs({ group, current }: { group: keyof typeof GROUPS; current: string }) {
  return (
    <nav aria-label="Seções" className="-mx-4 -mb-2 flex gap-6 overflow-x-auto border-b border-line px-4 print:hidden lg:mx-0 lg:px-0">
      {GROUPS[group].map(([href, label]) => {
        const active = href === current;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px shrink-0 border-b-2 pb-2.5 text-[15px] ${
              active ? "border-brand font-bold text-bone" : "border-transparent font-semibold text-muted hover:text-bone"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
