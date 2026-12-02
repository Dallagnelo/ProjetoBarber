"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { clearSavedScreens } from "@/lib/fresh";

export async function cancelAppointment(formData: FormData) {
  const { supabase } = await requireUser("/meus-agendamentos");
  const id = String(formData.get("id") ?? "");
  const { error } = await supabase.rpc("cancel_my_appointment", { p_id: id });
  if (error) {
    redirect(
      `/meus-agendamentos?erro=${encodeURIComponent("Não foi possível cancelar. Fale com a barbearia.")}`,
    );
  }
  clearSavedScreens();
  redirect("/meus-agendamentos?ok=cancelado");
}

export async function removeWaitlist(formData: FormData) {
  const { supabase } = await requireUser("/meus-agendamentos");
  await supabase.from("waitlist").delete().eq("id", String(formData.get("id") ?? ""));
  clearSavedScreens();
  redirect("/meus-agendamentos");
}
