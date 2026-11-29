import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

export async function getSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) return { supabase, userId: null, profile: null };
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, phone, role")
    .eq("id", userId)
    .single();
  return { supabase, userId, profile };
}

export async function requireUser(next: string) {
  const s = await getSession();
  if (!s.userId || !s.profile) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { ...s, userId: s.userId, profile: s.profile };
}

export async function requireStaff() {
  const s = await requireUser("/admin");
  if (s.profile.role === "client") redirect("/");
  return s;
}

export async function requireAdmin() {
  const s = await requireUser("/admin");
  if (s.profile.role !== "admin") redirect("/admin");
  return s;
}

export async function getShop() {
  const supabase = await createClient();
  const { data } = await supabase.from("shop_settings").select("*").single();
  return (
    data ?? {
      id: true,
      name: "Barbearia",
      phone: null,
      address: null,
      timezone: "America/Sao_Paulo",
      slot_interval_minutes: 15,
      min_cancel_hours: 2,
      max_days_ahead: 30,
      updated_at: "",
    }
  );
}
