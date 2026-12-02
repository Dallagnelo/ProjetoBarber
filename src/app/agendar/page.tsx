import { Suspense } from "react";
import { MobileShell } from "@/components/shell";
import { getShop, requireUser } from "@/lib/auth";
import { whatsappLink } from "@/lib/format";
import { addDays, ymdInTz } from "@/lib/time";
import { BookingWizard } from "./wizard";
import { PageSkeleton } from "@/components/skeleton";

// dado critico (horarios, estoque, pedidos): nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

export default function AgendarPage({ searchParams }: PageProps<"/agendar">) {
  return (
    <MobileShell size="medium">
      <Suspense fallback={<PageSkeleton />}>
        <AgendarContent searchParams={searchParams} />
      </Suspense>
    </MobileShell>
  );
}

async function AgendarContent({ searchParams }: Pick<PageProps<"/agendar">, "searchParams">) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const qs = new URLSearchParams(
    Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])),
  ).toString();
  const [{ supabase, userId, profile }, shop] = await Promise.all([requireUser(`/agendar${qs ? `?${qs}` : ""}`), getShop()]);

  const today = ymdInTz(new Date(), shop.timezone);
  const [
    { data: services },
    { data: barbers },
    { data: links },
    { data: hours },
    { data: status },
    { data: waiting },
  ] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, description, duration_minutes, price_cents, photo_url")
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    supabase.from("barbers").select("id, name, bio, photo_url").eq("active", true).order("name"),
    supabase.from("barber_services").select("barber_id, service_id"),
    supabase.from("working_hours").select("barber_id, weekday, start_time, end_time"),
    supabase.rpc("my_booking_status").maybeSingle(),
    supabase.from("waitlist").select("day, barber_id").eq("client_id", userId).gte("day", today),
  ]);

  // Remarcar: pre-seleciona servico e barbeiro do agendamento antigo
  let reschedule: { id: string; serviceIds: string[]; barberId: string } | null = null;
  const remarcar = one("remarcar");
  if (remarcar) {
    const { data } = await supabase
      .from("appointments")
      .select("id, service_id, extra_service_ids, barber_id, status, client_id")
      .eq("id", remarcar)
      .maybeSingle();
    if (data && data.client_id === userId && data.status === "scheduled") {
      reschedule = { id: data.id, serviceIds: [data.service_id, ...(data.extra_service_ids ?? [])], barberId: data.barber_id };
    }
  }

  const fromQuery = (one("servicos") ?? one("servico") ?? "").split(",").filter(Boolean);
  const dataParam = one("data");

  return (
    <BookingWizard
      services={services ?? []}
      coverUrl={(services ?? []).find((s) => s.photo_url)?.photo_url ?? null}
      userName={profile?.full_name?.split(" ")[0] ?? null}
      barbers={barbers ?? []}
      links={links ?? []}
      hours={hours ?? []}
      tz={shop.timezone}
      interval={shop.slot_interval_minutes}
      minCancelHours={shop.min_cancel_hours}
      days={Array.from({ length: Math.min(shop.max_days_ahead, 30) }, (_, i) => addDays(today, i))}
      initialServiceIds={reschedule?.serviceIds ?? fromQuery}
      initialBarberId={reschedule?.barberId ?? one("barbeiro") ?? null}
      initialYmd={dataParam && /^\d{4}-\d{2}-\d{2}$/.test(dataParam) ? dataParam : null}
      rescheduleId={reschedule?.id ?? null}
      blocked={
        status?.blocked
          ? {
              noShows: status.no_shows,
              whatsapp: whatsappLink(shop.phone, "Olá! Meu agendamento online está pausado por faltas. Pode liberar?"),
            }
          : null
      }
      waitlistDays={(waiting ?? []).map((w) => `${w.day}:${w.barber_id ?? ""}`)}
    />
  );
}
