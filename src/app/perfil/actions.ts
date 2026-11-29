"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

export async function updateProfile(formData: FormData) {
  const { supabase, userId } = await requireUser("/perfil");
  await supabase
    .from("profiles")
    .update({
      full_name: String(formData.get("full_name") ?? "").trim().slice(0, 120),
      phone: String(formData.get("phone") ?? "").trim().slice(0, 30) || null,
    })
    .eq("id", userId);
  redirect("/perfil?ok=1");
}
