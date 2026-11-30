"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/format";

function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === "string" ? value : "/";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function translate(message: string) {
  const m = message.toLowerCase();
  if (m.includes("already registered") || m.includes("already exists")) return "Este e-mail já tem conta. Entre com sua senha.";
  if (m.includes("password") && (m.includes("at least") || m.includes("weak"))) return "Senha fraca. Use pelo menos 6 caracteres.";
  if (m.includes("invalid email") || m.includes("email address") ) return "E-mail inválido.";
  if (m.includes("rate limit") || m.includes("security purposes")) return "Muitas tentativas. Aguarde um minuto e tente de novo.";
  if (m.includes("email not confirmed")) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  return "Não foi possível concluir. Tente de novo.";
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return h.get("origin") ?? `${proto}://${host}`;
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const next = safeNext(formData.get("next"));
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  if (error) {
    const msg = error.message.toLowerCase().includes("invalid") ? "E-mail ou senha inválidos." : translate(error.message);
    redirect(`/login?erro=${encodeURIComponent(msg)}&next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const next = safeNext(formData.get("next"));
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    options: {
      emailRedirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent(next)}`,
      data: {
        full_name: String(formData.get("full_name") ?? "").trim().slice(0, 120),
        phone: normalizePhone(String(formData.get("phone") ?? "")),
      },
    },
  });
  if (error) {
    redirect(
      `/login?modo=cadastro&erro=${encodeURIComponent(translate(error.message))}&next=${encodeURIComponent(next)}`,
    );
  }
  // Supabase devolve usuario sem identidades quando o e-mail ja existe
  if (data.user && data.user.identities?.length === 0) {
    redirect(`/login?erro=${encodeURIComponent("Este e-mail já tem conta. Entre com sua senha.")}&next=${encodeURIComponent(next)}`);
  }
  if (!data.session) {
    redirect(`/login?aviso=${encodeURIComponent("Conta criada! Enviamos um link de confirmação para o seu e-mail.")}`);
  }
  redirect(next);
}

export async function requestReset(formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "").trim();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origin()}/auth/confirm?next=/nova-senha`,
  });
  if (error && error.message.toLowerCase().includes("rate")) {
    redirect(`/recuperar-senha?erro=${encodeURIComponent(translate(error.message))}`);
  }
  // mesma resposta exista ou nao a conta
  redirect(
    `/login?aviso=${encodeURIComponent("Se houver uma conta com esse e-mail, enviamos um link para criar uma nova senha.")}`,
  );
}

export async function updatePassword(formData: FormData) {
  const supabase = await createClient();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  // mantem o "voltar para o perfil" quando a troca veio de la
  const back = formData.get("de") === "perfil" ? "&de=perfil" : "";
  if (password.length < 6) redirect(`/nova-senha?erro=${encodeURIComponent("Use pelo menos 6 caracteres.")}${back}`);
  if (password !== confirm) redirect(`/nova-senha?erro=${encodeURIComponent("As senhas não são iguais.")}${back}`);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const msg = error.message.toLowerCase().includes("session")
      ? "O link expirou. Peça um novo em Esqueci minha senha."
      : translate(error.message);
    redirect(`/nova-senha?erro=${encodeURIComponent(msg)}${back}`);
  }
  redirect("/perfil?ok=senha");
}

export async function signInWithGoogle(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) {
    redirect(`/login?erro=${encodeURIComponent("Não foi possível entrar com o Google.")}&next=${encodeURIComponent(next)}`);
  }
  redirect(data.url);
}
