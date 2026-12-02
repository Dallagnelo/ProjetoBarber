"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BagIcon,
  CalendarIcon,
  ChartIcon,
  QrIcon,
  SettingsIcon,
  UsersIcon,
} from "@/components/icons";

// barbeiro (sem ser admin) só usa a Agenda: as outras telas são do dono
const items = [
  { href: "/admin", label: "Agenda", Icon: CalendarIcon, staff: true },
  { href: "/admin/clientes", label: "Clientes", Icon: UsersIcon },
  { href: "/admin/faturamento", label: "Faturamento", Icon: ChartIcon },
  // Produtos junta vitrine, estoque e pedidos; Divulgar junta link/QR e avisos (abas no topo de cada tela)
  { href: "/admin/produtos", label: "Produtos", Icon: BagIcon, also: ["/admin/estoque", "/admin/pedidos"] },
  { href: "/admin/divulgar", label: "Divulgar", Icon: QrIcon, also: ["/admin/notificacoes"] },
  { href: "/admin/cadastros", label: "Cadastros", Icon: SettingsIcon },
];

export function AdminNav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu do painel" className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
      {items.filter((i) => admin || ("staff" in i && i.staff)).map((item) => {
        const { href, label, Icon } = item;
        const also: readonly string[] = ("also" in item && item.also) || [];
        const active = href === "/admin" ? path === "/admin" : [href, ...also].some((h) => path.startsWith(h));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex h-11 shrink-0 items-center gap-3 rounded-xl px-3.5 text-sm ${
              active ? "bg-card-2 font-bold text-bone [&>svg]:text-brand" : "font-medium text-muted hover:bg-card hover:text-bone"
            }`}
          >
            <Icon size={20} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
