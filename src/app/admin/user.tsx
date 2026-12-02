import Link from "next/link";
import { Avatar, LogoMark } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { AdminNav } from "./nav";

/** Menu conforme o papel: o barbeiro vê só a Agenda */
export async function AdminNavForRole() {
  const { profile } = await getSession();
  return <AdminNav admin={profile?.role === "admin"} />;
}

export async function AdminUser() {
  const { profile } = await getSession();
  if (!profile) return null;
  return (
    <Link href="/perfil" title="Editar meu perfil" className="flex items-center gap-2.5 rounded-[14px] bg-card p-3 hover:bg-line">
      {profile.role === "admin" ? (
        <LogoMark size={36} />
      ) : (
        <Avatar name={profile.full_name || "?"} size={36} />
      )}
      <div className="flex min-w-0 flex-col">
        <b className="truncate text-[13px]">{profile.full_name || "Adicionar meu nome"}</b>
        <span className="text-xs text-muted">{profile.role === "admin" ? "Administrador" : "Barbeiro"}</span>
      </div>
    </Link>
  );
}
