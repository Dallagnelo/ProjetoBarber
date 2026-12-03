// Envia as notificacoes pendentes por web push e, para lembretes de horario, tambem pelo WhatsApp.
// Chamado a cada minuto pelo pg_cron (ver supabase/migrations/*_push_schedule.sql).
// WhatsApp: Z-API (https://z-api.io). Segredos da funcao: ZAPI_INSTANCE_ID, ZAPI_TOKEN e
// ZAPI_CLIENT_TOKEN (obrigatorios); SITE_URL (opcional, link no fim da mensagem).
// Sem eles, o WhatsApp fica desligado e so o push sai.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

type Pending = {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  appointment_id: string | null;
};
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

type Config = { dispatch_secret: string; vapid_public_key: string; vapid_private_key: string; vapid_subject: string };

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
let config: Config | null = null;

Deno.serve(async (req) => {
  // chaves ficam no Vault do banco (lidas so com a chave de servico)
  if (!config) {
    const { data, error } = await supabase.rpc("push_config");
    if (error || !data) return Response.json({ error: error?.message ?? "sem configuracao" }, { status: 500 });
    config = data as Config;
  }
  if (!config.dispatch_secret || req.headers.get("x-dispatch-secret") !== config.dispatch_secret) {
    return new Response("forbidden", { status: 403 });
  }
  webpush.setVapidDetails(config.vapid_subject, config.vapid_public_key, config.vapid_private_key);

  const { data: queued, error: qErr } = await supabase.rpc("enqueue_reminders");
  if (qErr) console.error("enqueue_reminders", qErr.message);

  const { data: pending, error } = await supabase.rpc("claim_pending_notifications", { p_limit: 300 });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const list = (pending ?? []) as Pending[];
  if (!list.length) return Response.json({ queued, sent: 0 });

  // horario cancelado depois de criar o lembrete nao recebe push
  const apptIds = [...new Set(list.map((n) => n.appointment_id).filter(Boolean))] as string[];
  const active = new Set<string>();
  if (apptIds.length) {
    const { data } = await supabase.from("appointments").select("id").in("id", apptIds).eq("status", "scheduled");
    for (const a of data ?? []) active.add(a.id);
  }

  const userIds = [...new Set(list.map((n) => n.user_id))];
  const { data: subsData } = await supabase
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .in("user_id", userIds);
  const subs = (subsData ?? []) as Sub[];
  const dead = new Set<string>();
  let sent = 0;

  for (const n of list) {
    let status: string;
    if (n.appointment_id && !active.has(n.appointment_id)) {
      status = "skipped";
    } else {
      const mine = subs.filter((s) => s.user_id === n.user_id && !dead.has(s.id));
      if (!mine.length) {
        status = "no_device";
      } else {
        const payload = JSON.stringify({ title: n.title, body: n.body, url: n.url ?? "/notificacoes", tag: n.id });
        let ok = 0;
        await Promise.all(
          mine.map(async (s) => {
            try {
              await webpush.sendNotification(
                { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                payload,
                { TTL: n.kind === "reminder_2h" ? 2 * 3600 : 24 * 3600, urgency: "high" },
              );
              ok++;
            } catch (e) {
              const code = (e as { statusCode?: number }).statusCode;
              if (code === 404 || code === 410) dead.add(s.id);
              else console.error("push", code, (e as Error).message);
            }
          }),
        );
        sent += ok;
        status = ok ? `sent:${ok}` : "failed";
      }
    }
    await supabase.from("notifications").update({ push_status: status }).eq("id", n.id);
  }

  if (dead.size) await supabase.from("push_subscriptions").delete().in("id", [...dead]);

  let whatsapp = 0;
  try {
    whatsapp = await sendWhatsAppReminders(list.filter((n) => !n.appointment_id || active.has(n.appointment_id)));
  } catch (e) {
    console.error("whatsapp", (e as Error).message);
  }
  return Response.json({ queued, processed: list.length, sent, removed: dead.size, whatsapp });
});

// ---------------------------------------------------------------
// WhatsApp (Z-API: envia de um WhatsApp comum conectado por QR code)
// ---------------------------------------------------------------
const ZAPI_INSTANCE = Deno.env.get("ZAPI_INSTANCE_ID");
const ZAPI_TOKEN = Deno.env.get("ZAPI_TOKEN");
const ZAPI_CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");
const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://projeto-barber-datz.vercel.app").replace(/\/$/, "");
const WA_KINDS = new Set(["reminder_day", "reminder_2h"]);

/** "(47) 99999-0000" -> "5547999990000"; null se nao parece um celular */
function toE164(phone: string | null): string | null {
  if (!phone) return null;
  let d = phone.replace(/\D/g, "");
  if (d.length < 10) return null;
  if (!(d.length >= 12 && d.startsWith("55"))) d = `55${d}`;
  return d;
}

async function sendWhatsAppReminders(list: Pending[]): Promise<number> {
  const reminders = list.filter((n) => n.appointment_id && WA_KINDS.has(n.kind));
  if (!reminders.length || !ZAPI_INSTANCE || !ZAPI_TOKEN || !ZAPI_CLIENT_TOKEN) return 0;

  const { data: shop } = await supabase
    .from("shop_settings")
    .select("name, whatsapp_reminders, timezone")
    .limit(1)
    .single();
  if (!shop?.whatsapp_reminders) return 0;

  const userIds = [...new Set(reminders.map((n) => n.user_id))];
  const apptIds = [...new Set(reminders.map((n) => n.appointment_id!))];
  const [{ data: people }, { data: appts }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone, whatsapp_opt_in").in("id", userIds),
    supabase
      .from("appointments")
      .select("id, starts_at, services_label, services(name), barbers(name)")
      .in("id", apptIds),
  ]);
  const byUser = new Map((people ?? []).map((p) => [p.id, p]));
  const byAppt = new Map((appts ?? []).map((a) => [a.id, a]));
  const tz = shop.timezone || "America/Sao_Paulo";
  const hour = (iso: string) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const day = (iso: string) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "long", day: "2-digit", month: "2-digit" }).format(
      new Date(iso),
    );

  let sent = 0;
  for (const n of reminders) {
    const p = byUser.get(n.user_id);
    const a = byAppt.get(n.appointment_id!);
    const to = toE164(p?.phone ?? null);
    let status: string;
    let messageId: string | null = null;
    if (!p?.whatsapp_opt_in) status = "no_opt_in";
    else if (!to) status = "no_phone";
    else if (!a) status = "skipped";
    else {
      const service = a.services_label || (a.services as unknown as { name: string } | null)?.name || "Seu horário";
      const barber = (a.barbers as unknown as { name: string } | null)?.name || "a barbearia";
      const firstName = (p.full_name || "").trim().split(/\s+/)[0] || "tudo bem";
      const when =
        n.kind === "reminder_day" ? `amanhã, ${day(a.starts_at)}, às ${hour(a.starts_at)}` : `hoje às ${hour(a.starts_at)}`;
      const message =
        `Olá, ${firstName}! Lembrete da *${shop.name}*: ${service} com ${barber} ${when}.\n\n` +
        `Se precisar cancelar ou remarcar: ${SITE_URL}/meus-agendamentos\n\n` +
        `_Para não receber mais, desmarque a opção no seu perfil do app._`;
      try {
        const res = await fetch(`https://api.z-api.io/instances/${ZAPI_INSTANCE}/token/${ZAPI_TOKEN}/send-text`, {
          method: "POST",
          headers: { "Client-Token": ZAPI_CLIENT_TOKEN, "Content-Type": "application/json" },
          // pausa e "digitando..." deixam o envio mais parecido com o de uma pessoa
          body: JSON.stringify({ phone: to, message, delayMessage: 3 + Math.floor(Math.random() * 6), delayTyping: 2 }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && (json?.messageId || json?.zaapId)) {
          messageId = json.messageId ?? json.zaapId;
          status = "sent";
          sent++;
        } else {
          status = `failed:${res.status}`;
          console.error("whatsapp", res.status, JSON.stringify(json).slice(0, 300));
        }
      } catch (e) {
        status = "failed:network";
        console.error("whatsapp", (e as Error).message);
      }
    }
    await supabase.from("notifications").update({ wa_status: status, wa_message_id: messageId }).eq("id", n.id);
  }
  return sent;
}
