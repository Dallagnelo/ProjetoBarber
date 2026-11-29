// Envia as notificacoes pendentes por web push.
// Chamado a cada minuto pelo pg_cron (ver supabase/migrations/*_push_schedule.sql).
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
  return Response.json({ queued, processed: list.length, sent, removed: dead.size });
});
