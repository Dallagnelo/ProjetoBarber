import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatTime, ymdInTz } from "@/lib/time";
import { loadAppointments, periodRange, type Period } from "../data";

const STATUS: Record<string, string> = {
  scheduled: "Marcado",
  completed: "Atendido",
  cancelled: "Cancelado",
  no_show: "Faltou",
};

function cell(v: string | number) {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return new NextResponse("Não autorizado", { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", userId).single();
  if (profile?.role !== "admin") return new NextResponse("Não autorizado", { status: 403 });

  const { data: shop } = await supabase.from("shop_settings").select("timezone").single();
  const tz = shop?.timezone ?? "America/Sao_Paulo";
  const p = request.nextUrl.searchParams.get("periodo");
  const period: Period = p === "semana" || p === "ano" ? p : "mes";
  const range = periodRange(period, ymdInTz(new Date(), tz));
  const list = await loadAppointments(supabase, tz, range.start, range.end);

  const rows = [
    ["Data", "Hora", "Cliente", "Telefone", "Serviço", "Barbeiro", "Status", "Valor (R$)"],
    ...list.map((a) => {
      const d = new Date(a.starts_at);
      const ymd = ymdInTz(d, tz);
      return [
        `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`,
        formatTime(d, tz),
        a.client_name,
        a.client_phone ?? "",
        (a.services_label ?? a.services?.name) ?? "",
        a.barbers?.name ?? "",
        STATUS[a.status] ?? a.status,
        (a.price_cents / 100).toFixed(2).replace(".", ","),
      ];
    }),
  ];
  const csv = "﻿" + rows.map((r) => r.map(cell).join(";")).join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="faturamento-${period}-${range.start}.csv"`,
    },
  });
}
