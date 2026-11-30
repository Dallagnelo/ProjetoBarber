"use server";

import { redirect } from "next/navigation";
import { clearSavedScreens } from "@/lib/fresh";
import { getShop, requireUser } from "@/lib/auth";
import { barberSlots } from "@/lib/slots";
import { addDays, minutesInTz, ymdInTz } from "@/lib/time";

export type BookingInput = {
  serviceIds: string[];
  barberId: string;
  startsAt: string; // ISO
  notes: string;
  rescheduleId: string | null;
};

export async function createBooking(input: BookingInput): Promise<{ error: string }> {
  const [{ supabase, userId, profile }, shop] = await Promise.all([requireUser("/agendar"), getShop()]);
  const tz = shop.timezone;

  const start = new Date(input.startsAt);
  if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) {
    return { error: "Escolha um horário no futuro." };
  }
  const ymd = ymdInTz(start, tz);
  const lastDay = addDays(ymdInTz(new Date(), tz), shop.max_days_ahead);
  if (ymd > lastDay) return { error: "Esse dia ainda não está aberto para agendamento." };

  const ids = [...new Set(input.serviceIds)].slice(0, 6);
  if (!ids.length) return { error: "Escolha pelo menos um serviço." };

  const [{ data: chosen }, { data: links }, { data: hours }, { data: busy }] = await Promise.all([
    supabase.from("services").select("id, duration_minutes").in("id", ids).eq("active", true),
    supabase.from("barber_services").select("service_id").eq("barber_id", input.barberId),
    supabase.from("working_hours").select("barber_id, weekday, start_time, end_time").eq("barber_id", input.barberId),
    supabase.rpc("busy_slots", {
      p_barber_id: input.barberId,
      p_from: new Date(start.getTime() - 24 * 3600000).toISOString(),
      p_to: new Date(start.getTime() + 24 * 3600000).toISOString(),
    }),
  ]);

  if (!chosen || chosen.length !== ids.length) return { error: "Serviço indisponível." };
  if (links?.length && !ids.every((id) => links.some((l) => l.service_id === id))) {
    return { error: "Esse barbeiro não faz todos os serviços escolhidos." };
  }
  const duration = chosen.reduce((t, s) => t + s.duration_minutes, 0);

  // ignora o proprio agendamento que esta sendo remarcado
  let ownBusy = busy ?? [];
  let old: { starts_at: string; ends_at: string } | null = null;
  if (input.rescheduleId) {
    const { data } = await supabase
      .from("appointments")
      .select("id, starts_at, ends_at, status, client_id")
      .eq("id", input.rescheduleId)
      .maybeSingle();
    if (!data || data.client_id !== userId || data.status !== "scheduled") {
      return { error: "Agendamento original não encontrado." };
    }
    if (new Date(data.starts_at).getTime() < Date.now() + shop.min_cancel_hours * 3600000) {
      return {
        error: `Só é possível remarcar até ${shop.min_cancel_hours}h antes do horário. Fale com a barbearia.`,
      };
    }
    old = data;
    ownBusy = ownBusy.filter((b) => !(b.starts_at === data.starts_at && b.ends_at === data.ends_at));
  }

  const minutes = minutesInTz(start, tz);
  const slot = barberSlots({
    ymd,
    tz,
    barberId: input.barberId,
    hours: hours ?? [],
    busy: ownBusy,
    duration,
    interval: 1,
  }).find((s) => s.minutes === minutes);
  if (!slot) return { error: "Esse horário está fora do expediente do barbeiro." };
  if (!slot.free) return { error: "Esse horário acabou de ser ocupado. Escolha outro." };

  const { error } = await supabase.from("appointments").insert({
    client_id: userId,
    client_name: profile.full_name || "Cliente",
    client_phone: profile.phone,
    barber_id: input.barberId,
    service_id: ids[0],
    extra_service_ids: ids.slice(1),
    starts_at: start.toISOString(),
    ends_at: start.toISOString(), // recalculado no banco
    price_cents: 0, // recalculado no banco
    notes: input.notes.trim().slice(0, 500) || null,
  });
  if (error) {
    if (error.code === "23P01") return { error: "Esse horário acabou de ser ocupado. Escolha outro." };
    if (error.hint === "no_show_block") {
      return { error: "Seu agendamento online está pausado por faltas. Fale com a barbearia para liberar." };
    }
    return { error: "Não foi possível agendar. Tente de novo." };
  }

  if (input.rescheduleId && old) {
    await supabase.rpc("cancel_my_appointment", { p_id: input.rescheduleId });
  }

  clearSavedScreens();
  redirect(`/meus-agendamentos?ok=${input.rescheduleId ? "remarcado" : "agendado"}`);
}

export async function joinWaitlist(input: {
  day: string;
  barberId: string | null;
  serviceIds: string[];
}): Promise<{ error: string | null }> {
  const [{ supabase, userId }, shop] = await Promise.all([requireUser("/agendar"), getShop()]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day) || input.day < ymdInTz(new Date(), shop.timezone)) {
    return { error: "Escolha um dia válido." };
  }
  const { error } = await supabase.from("waitlist").insert({
    client_id: userId,
    day: input.day,
    barber_id: input.barberId,
    service_ids: input.serviceIds.slice(0, 6),
  });
  if (error && error.code !== "23505") return { error: "Não foi possível entrar na lista de espera." };
  clearSavedScreens();
  return { error: null };
}

