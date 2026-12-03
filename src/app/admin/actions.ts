"use server";

import { redirect } from "next/navigation";
import { clearSavedScreens } from "@/lib/fresh";
import { getShop, requireAdmin, requireStaff } from "@/lib/auth";
import { formatPrice as formatPriceBRL, isPaymentMethod, parsePriceToCents } from "@/lib/format";
import { isYmd, timeToMinutes, zonedToUtc } from "@/lib/time";
import type { Enums, TablesUpdate } from "@/lib/supabase/database.types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function back(path: string, params: Record<string, string>): never {
  const qs = new URLSearchParams(params).toString();
  clearSavedScreens();
  redirect(`${path}${path.includes("?") ? "&" : "?"}${qs}`);
}

/** "HH:MM" válido (00:00 a 23:59) */
const isTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
/** data AAAA-MM-DD que existe no calendário (31/02 não passa) */
const isRealDay = (ymd: string) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  return isYmd(ymd) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === ymd;
};

function safePath(value: string, fallback: string) {
  return value.startsWith("/admin") ? value : fallback;
}

// ---------------- Agenda ----------------

export async function setAppointmentStatus(formData: FormData) {
  const { supabase } = await requireStaff();
  const id = str(formData, "id");
  const status = str(formData, "status") as Enums<"appointment_status">;
  const ret = safePath(str(formData, "return"), "/admin");
  if (!["scheduled", "completed", "cancelled", "no_show"].includes(status)) back(ret, { erro: "Status inválido" });

  const patch: TablesUpdate<"appointments"> = { status };
  if (status === "completed") {
    // forma de pagamento e valor cobrado (pode ter desconto ou acréscimo)
    const method = str(formData, "payment_method");
    if (method && !isPaymentMethod(method)) back(ret, { erro: "Forma de pagamento inválida." });
    if (formData.has("payment_method")) patch.payment_method = method ? (method as Enums<"payment_method">) : null;
    const price = str(formData, "price");
    if (price) {
      const cents = parsePriceToCents(price);
      if (!Number.isFinite(cents) || cents < 0 || cents > 10_000_00) back(ret, { erro: "Valor cobrado inválido." });
      patch.price_cents = cents;
    }
  } else {
    patch.payment_method = null;
  }
  const { error } = await supabase.from("appointments").update(patch).eq("id", id);
  if (error) back(ret, { erro: error.code === "23P01" ? "Já existe outro horário nesse intervalo." : "Não foi possível salvar." });
  back(ret, { ok: status === "completed" ? "Atendimento registrado no caixa." : "Agendamento atualizado." });
}

export async function rescheduleAppointment(formData: FormData) {
  const [{ supabase, profile }, shop] = await Promise.all([requireStaff(), getShop()]);
  const id = str(formData, "id");
  const ymd = str(formData, "date");
  const time = str(formData, "time");
  const from = safePath(str(formData, "return"), "/admin");
  const reopen = `${from}${from.includes("?") ? "&" : "?"}sel=${encodeURIComponent(id)}&remarcar=1`;
  if (!isRealDay(ymd) || !isTime(time)) back(reopen, { erro: "Data ou horário inválido." });

  const { data: appt } = await supabase.from("appointments").select("status, barber_id").eq("id", id).maybeSingle();
  if (!appt) back(from, { erro: "Agendamento não encontrado." });
  if (appt.status !== "scheduled") back(reopen, { erro: "Só dá para remarcar horário que ainda não aconteceu." });

  const start = zonedToUtc(ymd, timeToMinutes(time), shop.timezone);
  // barbeiro só move na própria agenda; o admin pode trocar de barbeiro
  const barberId = profile.role === "admin" ? str(formData, "barber_id") || appt.barber_id : appt.barber_id;
  const { error } = await supabase
    .from("appointments")
    .update({ starts_at: start.toISOString(), barber_id: barberId })
    .eq("id", id);
  if (error) {
    back(reopen, {
      erro: error.code === "23P01" ? "Esse barbeiro já tem cliente nesse horário." : "Não foi possível remarcar.",
    });
  }
  back(`/admin?data=${ymd}&sel=${encodeURIComponent(id)}`, { ok: "Horário remarcado. O cliente recebe o aviso no app." });
}

export async function createWalkIn(formData: FormData) {
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const ymd = str(formData, "date");
  const time = str(formData, "time");
  const ret = `/admin?data=${ymd}`;
  if (!isYmd(ymd) || !/^\d{2}:\d{2}$/.test(time)) back(`${ret}&novo=1`, { erro: "Data ou horário inválido." });
  const start = zonedToUtc(ymd, timeToMinutes(time), shop.timezone);
  const { error } = await supabase.from("appointments").insert({
    client_name: str(formData, "client_name") || "Cliente",
    client_phone: str(formData, "client_phone") || null,
    barber_id: str(formData, "barber_id"),
    service_id: str(formData, "service_id"),
    extra_service_ids: formData.getAll("extra_service_ids").map(String).filter(Boolean).slice(0, 6),
    starts_at: start.toISOString(),
    ends_at: start.toISOString(),
    price_cents: 0,
    notes: str(formData, "notes") || null,
  });
  if (error) {
    back(`${ret}&novo=1`, {
      erro: error.code === "23P01" ? "Esse barbeiro já tem cliente nesse horário." : "Não foi possível agendar.",
    });
  }
  back(ret, { ok: "Agendamento criado." });
}

/** Bloqueio rápido pela agenda (almoço, compromisso): vira uma folga de algumas horas */
export async function blockTime(formData: FormData) {
  const [{ supabase, profile, userId }, shop] = await Promise.all([requireStaff(), getShop()]);
  const ymd = str(formData, "date");
  const start = str(formData, "start_time");
  const end = str(formData, "end_time");
  const ret = `/admin?data=${ymd}`;
  const reopen = `${ret}&bloquear=1`;
  if (!isRealDay(ymd) || !isTime(start) || !isTime(end)) back(reopen, { erro: "Data ou horário inválido." });
  if (end <= start) back(reopen, { erro: "O fim precisa ser depois do início." });

  let barberIds = formData.getAll("barber_id").map(String).filter(Boolean);
  if (profile.role !== "admin") {
    const { data: mine } = await supabase.from("barbers").select("id").eq("profile_id", userId);
    barberIds = (mine ?? []).map((b) => b.id);
  }
  if (!barberIds.length) back(reopen, { erro: "Escolha o barbeiro." });

  const reason = str(formData, "reason").slice(0, 80) || null;
  const { error } = await supabase.from("time_off").insert(
    barberIds.map((barber_id) => ({
      barber_id,
      starts_at: zonedToUtc(ymd, timeToMinutes(start), shop.timezone).toISOString(),
      ends_at: zonedToUtc(ymd, timeToMinutes(end), shop.timezone).toISOString(),
      reason,
    })),
  );
  if (error) back(reopen, { erro: "Não foi possível bloquear." });
  back(ret, { ok: "Horário bloqueado. Clientes não conseguem agendar nesse intervalo." });
}

export async function unblockTime(formData: FormData) {
  const { supabase } = await requireStaff();
  const ret = safePath(str(formData, "return"), "/admin");
  const { error } = await supabase.from("time_off").delete().eq("id", str(formData, "id"));
  if (error) back(ret, { erro: "Não foi possível desbloquear." });
  back(ret, { ok: "Horário liberado." });
}

// ---------------- Fotos (servicos e barbeiros) ----------------
const PHOTO_BUCKET = "photos";
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
type AdminClient = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

/** caminho no bucket "photos" quando a URL e de um arquivo nosso (links externos devolvem null) */
function ownPhotoPath(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? url.slice(i + marker.length) : null;
}

/**
 * Troca ou remove a foto de um servico/barbeiro a partir do formulario
 * (campo "image" e checkbox "remove_image"). Devolve uma mensagem de erro ou null.
 */
async function applyPhoto(
  supabase: AdminClient,
  formData: FormData,
  table: "services" | "barbers",
  id: string,
  current: string | null,
): Promise<string | null> {
  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    const ext = PHOTO_TYPES[file.type];
    if (!ext) return "Foto precisa ser JPG, PNG ou WEBP. O cadastro foi salvo sem trocar a foto.";
    if (file.size > 4 * 1024 * 1024) return "Foto muito grande (máx. 4 MB). O cadastro foi salvo sem trocar a foto.";
    const path = `${table}/${id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (error) return "Não foi possível enviar a foto. O cadastro foi salvo sem ela.";
    const url = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
    await supabase.from(table).update({ photo_url: url }).eq("id", id);
  } else if (formData.get("remove_image") === "on" && current) {
    await supabase.from(table).update({ photo_url: null }).eq("id", id);
  } else {
    return null;
  }
  const old = ownPhotoPath(current);
  if (old) await supabase.storage.from(PHOTO_BUCKET).remove([old]);
  return null;
}

// ---------------- Servicos ----------------

export async function saveService(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = str(formData, "id");
  const price = parsePriceToCents(str(formData, "price"));
  const duration = Number(str(formData, "duration"));
  const ret = "/admin/cadastros?aba=servicos";
  if (!str(formData, "name") || !Number.isFinite(price) || price < 0 || !(duration >= 5 && duration <= 480)) {
    back(`${ret}${id ? `&editar=${id}` : "&novo=1"}`, { erro: "Preencha nome, preço e duração (5 a 480 min)." });
  }
  const row = {
    name: str(formData, "name"),
    description: str(formData, "description") || null,
    price_cents: price,
    duration_minutes: duration,
    sort_order: Number(str(formData, "sort_order")) || 0,
    active: formData.get("active") === "on",
  };
  let current: string | null = null;
  let serviceId = id;
  if (id) {
    const { data: cur } = await supabase.from("services").select("photo_url").eq("id", id).maybeSingle();
    current = cur?.photo_url ?? null;
    const { error } = await supabase.from("services").update(row).eq("id", id);
    if (error) back(`${ret}&editar=${id}`, { erro: "Não foi possível salvar o serviço." });
  } else {
    const { data, error } = await supabase.from("services").insert(row).select("id").single();
    if (error || !data) back(`${ret}&novo=1`, { erro: "Não foi possível salvar o serviço." });
    serviceId = data.id;
  }
  const photoErr = await applyPhoto(supabase, formData, "services", serviceId, current);
  if (photoErr) back(`${ret}&editar=${serviceId}`, { erro: photoErr });
  back(ret, { ok: "Serviço salvo." });
}

// ---------------- Barbeiros ----------------

export async function saveBarber(formData: FormData) {
  const { supabase } = await requireAdmin();
  let id = str(formData, "id");
  const ret = "/admin/cadastros?aba=barbeiros";
  if (!str(formData, "name")) back(`${ret}${id ? `&editar=${id}` : "&novo=1"}`, { erro: "Informe o nome." });
  const profileId = str(formData, "profile_id") || null;
  const row = {
    name: str(formData, "name"),
    bio: str(formData, "bio") || null,
    active: formData.get("active") === "on",
    profile_id: profileId,
  };
  let current: string | null = null;
  if (id) {
    const { data: cur } = await supabase.from("barbers").select("photo_url").eq("id", id).maybeSingle();
    current = cur?.photo_url ?? null;
    const { error } = await supabase.from("barbers").update(row).eq("id", id);
    if (error) back(`${ret}${id ? `&editar=${id}` : "&novo=1"}`, { erro: "Não foi possível salvar. Essa conta já pode estar ligada a outro barbeiro." });
  } else {
    const { data, error } = await supabase.from("barbers").insert(row).select("id").single();
    if (error || !data) back(`${ret}${id ? `&editar=${id}` : "&novo=1"}`, { erro: "Não foi possível salvar o barbeiro." });
    id = data.id;
  }
  // conta ligada vira "barbeiro" (sem rebaixar admin)
  if (profileId) {
    await supabase.from("profiles").update({ role: "barber" }).eq("id", profileId).eq("role", "client");
  }
  // servicos que o barbeiro faz (nenhum marcado = todos)
  const serviceIds = formData.getAll("services").map(String).filter(Boolean);
  await supabase.from("barber_services").delete().eq("barber_id", id);
  if (serviceIds.length) {
    await supabase.from("barber_services").insert(serviceIds.map((service_id) => ({ barber_id: id, service_id })));
  }
  const photoErr = await applyPhoto(supabase, formData, "barbers", id, current);
  if (photoErr) back(`${ret}&editar=${id}`, { erro: photoErr });
  back(ret, { ok: "Barbeiro salvo." });
}

// ---------------- Horarios ----------------

export async function saveWorkingHours(formData: FormData) {
  const { supabase } = await requireAdmin();
  const barberId = str(formData, "barber_id");
  const ret = "/admin/cadastros?aba=horarios";
  const retErr = `${ret}&editar=${barberId}`;
  const rows: { barber_id: string; weekday: number; start_time: string; end_time: string }[] = [];
  for (let wd = 0; wd < 7; wd++) {
    if (formData.get(`on_${wd}`) !== "on") continue;
    const s1 = str(formData, `s1_${wd}`);
    const e1 = str(formData, `e1_${wd}`);
    const s2 = str(formData, `s2_${wd}`);
    const e2 = str(formData, `e2_${wd}`);
    if (s1 && e1) {
      if (e1 <= s1) back(retErr, { erro: "O fim do expediente precisa ser depois do início." });
      rows.push({ barber_id: barberId, weekday: wd, start_time: s1, end_time: e1 });
    }
    if (s2 && e2) {
      if (e2 <= s2 || (e1 && s2 < e1)) back(retErr, { erro: "O segundo período precisa começar depois do primeiro." });
      rows.push({ barber_id: barberId, weekday: wd, start_time: s2, end_time: e2 });
    }
  }
  const targets =
    formData.get("all") === "on"
      ? ((await supabase.from("barbers").select("id")).data ?? []).map((b) => b.id)
      : [barberId];
  for (const target of targets) {
    await supabase.from("working_hours").delete().eq("barber_id", target);
    if (rows.length) {
      const { error } = await supabase
        .from("working_hours")
        .insert(rows.map((r) => ({ ...r, barber_id: target })));
      if (error) back(retErr, { erro: "Não foi possível salvar os horários." });
    }
  }
  back(ret, { ok: targets.length > 1 ? "Horários salvos para todos os barbeiros." : "Horários salvos." });
}

// ---------------- Folgas ----------------

export async function addTimeOff(formData: FormData) {
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const ret = "/admin/cadastros?aba=folgas";
  const from = str(formData, "from");
  const to = str(formData, "to") || from;
  const startTime = str(formData, "start_time");
  const endTime = str(formData, "end_time");
  if (!isYmd(from) || !isYmd(to) || to < from) back(`${ret}&novo=1`, { erro: "Datas inválidas." });
  const partial = Boolean(startTime && endTime);
  const startsAt = zonedToUtc(from, partial ? timeToMinutes(startTime) : 0, shop.timezone);
  const endsAt = zonedToUtc(to, partial ? timeToMinutes(endTime) : 24 * 60, shop.timezone);
  if (endsAt <= startsAt) back(`${ret}&novo=1`, { erro: "O fim precisa ser depois do início." });

  const who = str(formData, "barber_id");
  const ids =
    who === "todos" ? ((await supabase.from("barbers").select("id")).data ?? []).map((b) => b.id) : [who];
  const { error } = await supabase.from("time_off").insert(
    ids.map((barber_id) => ({
      barber_id,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      reason: str(formData, "reason") || null,
    })),
  );
  if (error) back(`${ret}&novo=1`, { erro: "Não foi possível salvar a folga." });
  const { count } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .in("barber_id", ids)
    .eq("status", "scheduled")
    .lt("starts_at", endsAt.toISOString())
    .gt("ends_at", startsAt.toISOString());
  back(ret, {
    ok: count
      ? `Folga cadastrada. Atenção: ${count} ${count === 1 ? "cliente já tinha" : "clientes já tinham"} horário nesse período. Veja na agenda e avise.`
      : "Folga cadastrada.",
  });
}

export async function deleteTimeOff(formData: FormData) {
  const { supabase } = await requireAdmin();
  await supabase.from("time_off").delete().eq("id", str(formData, "id"));
  back("/admin/cadastros?aba=folgas", { ok: "Folga removida." });
}

// ---------------- Barbearia ----------------

export async function saveShop(formData: FormData) {
  const { supabase } = await requireAdmin();
  const ret = "/admin/cadastros?aba=barbearia";
  const interval = Number(str(formData, "slot_interval_minutes"));
  const minCancel = Number(str(formData, "min_cancel_hours"));
  const maxDays = Number(str(formData, "max_days_ahead"));
  const maxNoShows = Number(str(formData, "max_no_shows") || "0");
  if (
    !(interval >= 5 && interval <= 120) ||
    !(minCancel >= 0) ||
    !(maxDays >= 1 && maxDays <= 365) ||
    !(maxNoShows >= 0 && maxNoShows <= 20)
  ) {
    back(`${ret}&editar=1`, { erro: "Confira os números das regras de agendamento." });
  }
  const { error } = await supabase
    .from("shop_settings")
    .update({
      name: str(formData, "name") || "Barbearia",
      phone: str(formData, "phone") || null,
      address: str(formData, "address") || null,
      slot_interval_minutes: interval,
      min_cancel_hours: minCancel,
      max_days_ahead: maxDays,
      max_no_shows: Math.round(maxNoShows),
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) back(`${ret}&editar=1`, { erro: "Não foi possível salvar." });
  back(ret, { ok: "Dados da barbearia salvos." });
}

// ---------------- Clientes / papeis ----------------

export async function setRole(formData: FormData) {
  const { supabase, userId } = await requireAdmin();
  const id = str(formData, "id");
  const role = str(formData, "role") as Enums<"user_role">;
  const ret = "/admin/cadastros?aba=barbeiros";
  if (!["client", "barber", "admin"].includes(role)) back(ret, { erro: "Papel inválido." });
  if (id === userId && role !== "admin") back(ret, { erro: "Você não pode remover seu próprio acesso de admin." });
  const { error } = await supabase.from("profiles").update({ role }).eq("id", id);
  if (error) back(ret, { erro: "Não foi possível alterar o papel." });
  back(ret, {
    ok: role === "admin" ? "Agora essa pessoa vê o painel inteiro." : role === "barber" ? "Agora essa pessoa vê a própria agenda." : "Acesso ao painel removido.",
  });
}

export async function resetNoShows(formData: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from("profiles")
    .update({ no_show_reset_at: new Date().toISOString() })
    .eq("id", str(formData, "id"));
  if (error) back("/admin/clientes", { erro: "Não foi possível liberar o cliente." });
  back("/admin/clientes", { ok: "Cliente liberado para agendar online." });
}

// ---------------- Produtos ----------------
const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function saveProduct(formData: FormData) {
  const { supabase } = await requireAdmin();
  const ret = "/admin/produtos";
  const id = str(formData, "id");
  const reopen = id ? `${ret}?editar=${id}` : `${ret}?novo=1`;
  const name = str(formData, "name");
  const price = parsePriceToCents(str(formData, "price"));
  if (!name || !Number.isFinite(price) || price < 0) back(reopen, { erro: "Preencha nome e preço." });

  const row = {
    name: name.slice(0, 120),
    description: str(formData, "description").slice(0, 600) || null,
    category_id: str(formData, "category_id") || null,
    price_cents: price,
    // com controle de estoque ligado o banco recalcula sozinho pela quantidade
    // o campo so aparece em produto sem controle de estoque; produto novo sem quantidade fica disponivel
    in_stock: formData.has("in_stock_field") ? formData.get("in_stock") === "on" : true,
    active: formData.get("active") === "on",
    sort_order: Number(str(formData, "sort_order")) || 0,
  };

  let productId = id;
  let oldImage: string | null = null;
  if (id) {
    const { data: cur } = await supabase.from("products").select("image_path").eq("id", id).maybeSingle();
    oldImage = cur?.image_path ?? null;
    const { error } = await supabase.from("products").update(row).eq("id", id);
    if (error) back(reopen, { erro: "Não foi possível salvar o produto." });
  } else {
    const { data, error } = await supabase.from("products").insert(row).select("id").single();
    if (error || !data) back(reopen, { erro: "Não foi possível salvar o produto." });
    productId = data!.id;
    // quantidade inicial: liga o controle de estoque do produto
    const initial = str(formData, "initial_stock");
    const qty = Number(initial);
    if (initial !== "" && Number.isInteger(qty) && qty >= 0) {
      await supabase.rpc("stock_move", {
        p_product: productId,
        p_kind: qty > 0 ? "entrada" : "ajuste",
        p_qty: qty,
        p_note: "Estoque inicial",
      });
    }
    // produto novo na vitrine: avisa os clientes (se marcado)
    if (row.active && formData.get("notify") === "on") {
      await supabase.rpc("send_announcement", {
        p_title: "Novidade na vitrine",
        p_body: `${row.name} chegou por ${formatPriceBRL(row.price_cents)}. Confira!`,
        p_url: "/produtos",
        p_kind: "product",
        p_product_id: productId,
      });
    }
  }

  const file = formData.get("image");
  const removeImage = formData.get("remove_image") === "on";
  if (file instanceof File && file.size > 0) {
    const ext = IMAGE_TYPES[file.type];
    const again = `${ret}?editar=${productId}`;
    if (!ext) back(again, { erro: "Foto precisa ser JPG, PNG ou WEBP. O produto foi salvo sem trocar a foto." });
    if (file.size > 4 * 1024 * 1024) back(again, { erro: "Foto muito grande (máx. 4 MB). O produto foi salvo sem trocar a foto." });
    const path = `${productId}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("products")
      .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (upErr) back(again, { erro: "Não foi possível enviar a foto. O produto foi salvo sem ela." });
    await supabase.from("products").update({ image_path: path }).eq("id", productId);
    if (oldImage) await supabase.storage.from("products").remove([oldImage]);
  } else if (removeImage && oldImage) {
    await supabase.from("products").update({ image_path: null }).eq("id", productId);
    await supabase.storage.from("products").remove([oldImage]);
  }

  // fotos extras: remove as marcadas e envia as novas
  const removeGallery = formData.getAll("gallery_remove").map(String);
  const newFiles = formData.getAll("gallery").filter((f): f is File => f instanceof File && f.size > 0);
  if (removeGallery.length || newFiles.length) {
    const { data: cur } = await supabase.from("products").select("gallery_paths").eq("id", productId).maybeSingle();
    let gallery = (cur?.gallery_paths ?? []).filter((g) => !removeGallery.includes(g));
    const toDelete = (cur?.gallery_paths ?? []).filter((g) => removeGallery.includes(g));
    let failed = 0;
    for (const [i, f] of newFiles.slice(0, Math.max(0, 8 - gallery.length)).entries()) {
      const ext = IMAGE_TYPES[f.type];
      if (!ext || f.size > 4 * 1024 * 1024) {
        failed++;
        continue;
      }
      const path = `${productId}/g-${Date.now()}-${i}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("products")
        .upload(path, f, { contentType: f.type, cacheControl: "31536000", upsert: false });
      if (upErr) failed++;
      else gallery = [...gallery, path];
    }
    const { error: galErr } = await supabase.from("products").update({ gallery_paths: gallery }).eq("id", productId);
    if (galErr) {
      // lista nao foi salva: desfaz os envios novos e mantem as fotos antigas
      const uploaded = gallery.filter((g) => !(cur?.gallery_paths ?? []).includes(g));
      if (uploaded.length) await supabase.storage.from("products").remove(uploaded);
      back(`${ret}?editar=${productId}`, { erro: "Produto salvo, mas as fotos extras não foram atualizadas." });
    }
    // so apaga os arquivos depois que a lista nova foi salva
    if (toDelete.length) await supabase.storage.from("products").remove(toDelete);
    if (failed) back(`${ret}?editar=${productId}`, { erro: `Produto salvo, mas ${failed} foto(s) não foram enviadas.` });
  }

  back(ret, { ok: "Produto salvo." });
}

export async function deleteProduct(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = str(formData, "id");
  const { data: cur } = await supabase.from("products").select("image_path, gallery_paths").eq("id", id).maybeSingle();
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) back("/admin/produtos", { erro: "Não foi possível excluir o produto." });
  const files = [cur?.image_path, ...(cur?.gallery_paths ?? [])].filter((f): f is string => !!f);
  if (files.length) await supabase.storage.from("products").remove(files);
  back("/admin/produtos", { ok: "Produto excluído." });
}

// ---------------- Categorias de produtos ----------------
export async function saveCategory(formData: FormData) {
  const { supabase } = await requireAdmin();
  const ret = "/admin/produtos?aba=categorias";
  const id = str(formData, "id");
  const reopen = id ? `${ret}&editar=${id}` : `${ret}&novo=1`;
  const name = str(formData, "name").slice(0, 60);
  if (!name) back(reopen, { erro: "Informe o nome da categoria." });
  const row = {
    name,
    visible: formData.get("visible") === "on",
    sort_order: Number(str(formData, "sort_order")) || 0,
  };

  let categoryId = id;
  if (id) {
    const { error } = await supabase.from("product_categories").update(row).eq("id", id);
    if (error) back(reopen, { erro: error.code === "23505" ? "Já existe uma categoria com esse nome." : "Não foi possível salvar." });
  } else {
    const { data, error } = await supabase.from("product_categories").insert(row).select("id").single();
    if (error || !data)
      back(reopen, { erro: error?.code === "23505" ? "Já existe uma categoria com esse nome." : "Não foi possível salvar." });
    categoryId = data!.id;
  }

  // produtos escolhidos entram na categoria; os que foram desmarcados saem
  const chosen = formData
    .getAll("products")
    .map(String)
    .filter((v) => /^[0-9a-f-]{36}$/i.test(v));
  const { error: outErr } = chosen.length
    ? await supabase
        .from("products")
        .update({ category_id: null })
        .eq("category_id", categoryId)
        .not("id", "in", `(${chosen.join(",")})`)
    : await supabase.from("products").update({ category_id: null }).eq("category_id", categoryId);
  const { error: inErr } = chosen.length
    ? await supabase.from("products").update({ category_id: categoryId }).in("id", chosen)
    : { error: null };
  if (outErr || inErr) back(ret, { erro: "Categoria salva, mas não foi possível atualizar os produtos dela." });

  back(ret, { ok: "Categoria salva." });
}

export async function deleteCategory(formData: FormData) {
  const { supabase } = await requireAdmin();
  const ret = "/admin/produtos?aba=categorias";
  const { error } = await supabase.from("product_categories").delete().eq("id", str(formData, "id"));
  if (error) back(ret, { erro: "Não foi possível excluir a categoria." });
  back(ret, { ok: "Categoria excluída. Os produtos dela ficaram sem categoria." });
}

// ---------------- Notificacoes ----------------
export async function saveNotificationSettings(formData: FormData) {
  const { supabase } = await requireAdmin();
  const ret = "/admin/notificacoes";
  const { error } = await supabase
    .from("shop_settings")
    .update({
      remind_day_before: formData.get("remind_day_before") === "on",
      remind_2h: formData.get("remind_2h") === "on",
      whatsapp_reminders: formData.get("whatsapp_reminders") === "on",
      notify_new_products: formData.get("notify_new_products") === "on",
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) back(ret, { erro: "Não foi possível salvar as regras." });
  back(ret, { ok: "Regras de notificação salvas." });
}

const LINKS = ["/", "/produtos", "/agendar", "/meus-agendamentos", "/notificacoes"];

export async function sendAnnouncement(formData: FormData) {
  const { supabase } = await requireAdmin();
  const ret = "/admin/notificacoes";
  const title = str(formData, "title").slice(0, 80);
  const body = str(formData, "body").slice(0, 300);
  const url = str(formData, "url");
  if (!title || !body) back(`${ret}?novo=1`, { erro: "Preencha o título e a mensagem." });
  const { data, error } = await supabase.rpc("send_announcement", {
    p_title: title,
    p_body: body,
    p_url: LINKS.includes(url) ? url : "/notificacoes",
  });
  if (error) back(`${ret}?novo=1`, { erro: "Não foi possível enviar o aviso." });
  back(ret, { ok: `Aviso enviado para ${data ?? 0} ${data === 1 ? "pessoa" : "pessoas"}. Chega em até 1 minuto.` });
}

// ---------------- Estoque ----------------
const STOCK_KINDS = ["entrada", "perda", "ajuste"] as const;

export async function moveStock(formData: FormData) {
  const { supabase } = await requireAdmin();
  const ret = safePath(str(formData, "return"), "/admin/estoque");
  const productId = str(formData, "product_id");
  const kind = str(formData, "kind") as (typeof STOCK_KINDS)[number];
  const qty = Number(str(formData, "qty"));
  const reopen = `/admin/estoque?mover=${productId || "1"}&tipo=${kind}`;
  if (!productId) back(reopen, { erro: "Escolha o produto." });
  if (!STOCK_KINDS.includes(kind)) back(reopen, { erro: "Escolha o tipo de movimento." });
  if (!Number.isInteger(qty) || qty < 0 || (kind !== "ajuste" && qty === 0))
    back(reopen, { erro: "Informe uma quantidade válida." });

  const { data, error } = await supabase.rpc("stock_move", {
    p_product: productId,
    p_kind: kind,
    p_qty: qty,
    p_note: str(formData, "note").slice(0, 200) || undefined,
  });
  if (error)
    back(reopen, {
      erro: error.code === "23514" ? "Não há unidades suficientes para tirar do estoque." : "Não foi possível salvar.",
    });
  const label = kind === "entrada" ? "Entrada registrada" : kind === "perda" ? "Saída registrada" : "Estoque ajustado";
  back(ret, { ok: `${label}. Agora tem ${data} em estoque.` });
}

// ---------------- Pedidos ----------------
export async function createOrder(formData: FormData) {
  const { supabase } = await requireAdmin();
  const reopen = "/admin/pedidos?novo=1";
  const name = str(formData, "customer_name");
  if (!name) back(reopen, { erro: "Informe o nome do cliente." });

  const items: { product_id: string; qty: number }[] = [];
  for (const [k, v] of formData.entries()) {
    if (!k.startsWith("qty_")) continue;
    const qty = Number(v);
    if (Number.isInteger(qty) && qty > 0) items.push({ product_id: k.slice(4), qty: Math.min(qty, 999) });
  }
  if (!items.length) back(reopen, { erro: "Escolha pelo menos um produto." });

  // liga ao cadastro do cliente quando o nome bate exatamente
  const { data: match } = await supabase
    .from("profiles")
    .select("id, phone")
    .ilike("full_name", name.replace(/[%_\\]/g, "\\$&"))
    .limit(2);
  const client = match?.length === 1 ? match[0] : null;

  const pickedUp = formData.get("picked_up") === "on";
  const method = str(formData, "payment_method");
  const { data: orderId, error } = await supabase.rpc("create_order", {
    p_customer_name: name,
    p_items: items,
    p_client: client?.id,
    p_customer_phone: str(formData, "customer_phone") || client?.phone || undefined,
    p_note: str(formData, "note") || undefined,
    p_picked_up: pickedUp,
  });
  if (error) {
    const msg =
      error.code === "23514"
        ? `Sem estoque suficiente${error.message.includes(":") ? ` de ${error.message.split(":").slice(1).join(":").trim()}` : ""}.`
        : "Não foi possível registrar o pedido.";
    back(reopen, { erro: msg });
  }
  if (orderId && isPaymentMethod(method)) {
    const { error: payError } = await supabase.rpc("set_order_payment", { p_order: orderId, p_method: method });
    if (payError) back("/admin/pedidos", { erro: "Pedido registrado, mas a forma de pagamento não foi salva." });
  }
  back(pickedUp ? "/admin/pedidos?aba=retirados" : "/admin/pedidos", {
    ok: pickedUp ? "Venda registrada e estoque atualizado." : "Pedido registrado. Os produtos ficaram reservados.",
  });
}

export async function setOrderStatus(formData: FormData) {
  const { supabase } = await requireAdmin();
  const ret = safePath(str(formData, "return"), "/admin/pedidos");
  const status = str(formData, "status") as Enums<"order_status">;
  if (!["reservado", "retirado", "cancelado"].includes(status)) back(ret, { erro: "Situação inválida." });
  const { error } = await supabase.rpc("set_order_status", { p_order: str(formData, "id"), p_status: status });
  if (error) back(ret, { erro: "Não foi possível atualizar o pedido." });
  const method = str(formData, "payment_method");
  if (status === "retirado" && isPaymentMethod(method)) {
    const { error: payError } = await supabase.rpc("set_order_payment", { p_order: str(formData, "id"), p_method: method });
    if (payError) back(ret, { erro: "Pedido marcado como retirado, mas a forma de pagamento não foi salva." });
  }
  back(ret, {
    ok:
      status === "retirado"
        ? "Pedido marcado como retirado."
        : status === "cancelado"
          ? "Pedido cancelado. Os produtos voltaram para o estoque."
          : "Pedido voltou para aguardando retirada.",
  });
}
