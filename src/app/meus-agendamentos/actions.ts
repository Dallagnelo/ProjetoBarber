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

export async function submitReview(appointmentId: string, rating: number, comment: string): Promise<{ error: string | null }> {
  const { supabase } = await requireUser("/meus-agendamentos");
  const { error } = await supabase.rpc("submit_review", {
    p_appointment: appointmentId,
    p_rating: Math.round(rating),
    p_comment: comment.slice(0, 500),
  });
  if (!error) clearSavedScreens();
  return { error: error ? "Não foi possível enviar a avaliação." : null };
}

export async function removeWaitlist(formData: FormData) {
  const { supabase } = await requireUser("/meus-agendamentos");
  await supabase.from("waitlist").delete().eq("id", String(formData.get("id") ?? ""));
  clearSavedScreens();
  redirect("/meus-agendamentos");
}
