import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Arquivo .ics para adicionar o horario a agenda do celular, com lembrete 1h antes
function stamp(iso: string) {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function esc(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

export async function GET(request: NextRequest, ctx: RouteContext<"/meus-agendamentos/calendario/[id]">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.redirect(new URL("/login", request.url));

  const [{ data: a }, { data: shop }] = await Promise.all([
    supabase
      .from("appointments")
      .select("id, starts_at, ends_at, notes, services_label, services(name), barbers(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("shop_settings").select("name, address, phone").single(),
  ]);
  if (!a) return new NextResponse("Agendamento não encontrado", { status: 404 });

  const shopName = shop?.name ?? "Barbearia";
  const title = `${(a.services_label ?? a.services?.name) ?? "Horário"} · ${shopName}`;
  const desc = [`Com ${a.barbers?.name ?? ""}`, shop?.phone ? `Telefone: ${shop.phone}` : "", a.notes ? `Obs.: ${a.notes}` : ""]
    .filter(Boolean)
    .join("\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AppBarber//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${a.id}@appbarber`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(a.starts_at)}`,
    `DTEND:${stamp(a.ends_at)}`,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(desc)}`,
    shop?.address ? `LOCATION:${esc(shop.address)}` : "",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(title)}`,
    "TRIGGER:-PT1H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="horario-barbearia.ics"`,
    },
  });
}
