"use server";

import { redirect } from "next/navigation";
import { clearSavedScreens } from "@/lib/fresh";
import { requireUser } from "@/lib/auth";
import { normalizePhone } from "@/lib/format";

export async function updateProfile(formData: FormData) {
  const { supabase, userId } = await requireUser("/perfil");
  await supabase
    .from("profiles")
    .update({
      full_name: String(formData.get("full_name") ?? "").trim().slice(0, 120),
      phone: normalizePhone(String(formData.get("phone") ?? "")),
    })
    .eq("id", userId);
  clearSavedScreens();
  redirect("/perfil?ok=1");
}
