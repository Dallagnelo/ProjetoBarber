"use server";

import { redirect } from "next/navigation";
import { getShop, requireUser } from "@/lib/auth";
import { barberSlots } from "@/lib/slots";
import { addDays, minutesInTz, ymdInTz } from "@/lib/time";

export type BookingInput = {
  serviceId: string;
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

  const [{ data: service }, { data: links }, { data: hours }, { data: busy }] = await Promise.all([
    supabase.from("services").select("id, duration_minutes").eq("id", input.serviceId).eq("active", true).maybeSingle(),
    supabase.from("barber_services").select("service_id").eq("barber_id", input.barberId),
    supabase.from("working_hours").select("barber_id, weekday, start_time, end_time").eq("barber_id", input.barberId),
    supabase.rpc("busy_slots", {
      p_barber_id: input.barberId,
      p_from: new Date(start.getTime() - 24 * 3600000).toISOString(),
      p_to: new Date(start.getTime() + 24 * 3600000).toISOString(),
    }),
  ]);

  if (!service) return { error: "Serviço indisponível." };
  if (links?.length && !links.some((l) => l.service_id === service.id)) {
    return { error: "Esse barbeiro não faz esse serviço." };
  }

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
    duration: service.duration_minutes,
    interval: 1,
  }).find((s) => s.minutes === minutes);
  if (!slot) return { error: "Esse horário está fora do expediente do barbeiro." };
  if (!slot.free) return { error: "Esse horário acabou de ser ocupado. Escolha outro." };

  const { error } = await supabase.from("appointments").insert({
    client_id: userId,
    client_name: profile.full_name || "Cliente",
    client_phone: profile.phone,
    barber_id: input.barberId,
    service_id: service.id,
    starts_at: start.toISOString(),
    ends_at: start.toISOString(), // recalculado no banco
    price_cents: 0, // recalculado no banco
    notes: input.notes.trim().slice(0, 500) || null,
  });
  if (error) {
    if (error.code === "23P01") return { error: "Esse horário acabou de ser ocupado. Escolha outro." };
    return { error: "Não foi possível agendar. Tente de novo." };
  }

  if (input.rescheduleId && old) {
    await supabase.rpc("cancel_my_appointment", { p_id: input.rescheduleId });
  }

  redirect(`/meus-agendamentos?ok=${input.rescheduleId ? "remarcado" : "agendado"}`);
}
