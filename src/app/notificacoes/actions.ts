"use server";

import { createClient } from "@/lib/supabase/server";
import { clearSavedScreens } from "@/lib/fresh";

export async function savePushSubscription(sub: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent: string;
}) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: String(sub.endpoint),
    p_p256dh: String(sub.keys?.p256dh ?? ""),
    p_auth: String(sub.keys?.auth ?? ""),
    p_user_agent: String(sub.userAgent ?? "").slice(0, 300),
  });
  return { ok: !error };
}

export async function removePushSubscription(endpoint: string) {
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: true };
}

export async function markAllRead() {
  const supabase = await createClient();
  await supabase.rpc("mark_notifications_read");
  clearSavedScreens();
}
