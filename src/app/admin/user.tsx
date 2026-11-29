import { Avatar } from "@/components/ui";
import { getSession } from "@/lib/auth";

export async function AdminUser() {
  const { profile } = await getSession();
  if (!profile) return null;
  return (
    <div className="flex items-center gap-2.5 rounded-[14px] bg-card p-3">
      <Avatar name={profile.full_name || "?"} size={36} />
      <div className="flex min-w-0 flex-col">
        <b className="truncate text-[13px]">{profile.full_name || "Sem nome"}</b>
        <span className="text-xs text-muted">{profile.role === "admin" ? "Administrador" : "Barbeiro"}</span>
      </div>
    </div>
  );
}
