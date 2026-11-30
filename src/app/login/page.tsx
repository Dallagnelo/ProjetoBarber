import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Suspense } from "react";
import { Alert, LogoMark } from "@/components/ui";
import { MobileShell } from "@/components/shell";
import { BackIcon } from "@/components/icons";
import { googleLoginEnabled } from "@/lib/auth-providers";
import { signIn, signInWithGoogle, signUp } from "./actions";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <MobileShell size="narrow">
      <Suspense>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </MobileShell>
  );
}

async function LoginForm({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const get = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const cadastro = get("modo") === "cadastro";
  const next = get("next") ?? "/";
  const erro = get("erro");
  const aviso = get("aviso");
  const google = await googleLoginEnabled();

  return (
    <main className="flex flex-1 flex-col gap-6 px-5 pb-6 pt-7 lg:pt-10">
      <div className="flex items-center gap-3">
        <Link
          href="/"
          aria-label="Voltar"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
        >
          <BackIcon size={20} />
        </Link>
        <span className="flex items-center gap-3 lg:hidden">
          <LogoMark size={36} />
          <span className="font-display text-2xl tracking-[1px]">APPBARBER</span>
        </span>
      </div>

      <h1 className="font-display m-0 text-[44px] leading-[0.95]">
        {cadastro ? (
          <>
            CRIE SUA
            <br />
            CONTA
          </>
        ) : (
          <>
            ENTRE PARA
            <br />
            AGENDAR
          </>
        )}
      </h1>

      {erro && <Alert kind="error">{erro}</Alert>}
      {aviso && <Alert kind="ok">{aviso}</Alert>}

      <form action={cadastro ? signUp : signIn} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        {cadastro && (
          <>
            <label className="flex flex-col gap-2">
              <span className="label">Nome completo</span>
              <input name="full_name" autoComplete="name" required className="field" />
            </label>
            <label className="flex flex-col gap-2">
              <span className="label">WhatsApp</span>
              <input name="phone" type="tel" autoComplete="tel" placeholder="(11) 9 0000-0000" className="field" />
            </label>
          </>
        )}
        <label className="flex flex-col gap-2">
          <span className="label">E-mail</span>
          <input name="email" type="email" autoComplete="email" required className="field" />
        </label>
        <label className="flex flex-col gap-2">
          <span className="label">Senha</span>
          <input
            name="password"
            type="password"
            autoComplete={cadastro ? "new-password" : "current-password"}
            minLength={6}
            required
            className="field"
          />
        </label>
        {!cadastro && (
          <Link href="/recuperar-senha" className="self-end text-[13px] font-semibold text-brand">
            Esqueci minha senha
          </Link>
        )}
        <SubmitButton className="btn-primary mt-2" pendingText={cadastro ? "Criando conta..." : "Entrando..."}>
          {cadastro ? "Criar conta" : "Entrar"}
        </SubmitButton>
      </form>

      {google && (
        <div className="flex flex-col items-center gap-4">
          <div className="flex w-full items-center gap-3 text-[13px] text-muted">
            <span className="h-px flex-1 bg-line" />
            ou {cadastro ? "crie com" : "entre com"}
            <span className="h-px flex-1 bg-line" />
          </div>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <SubmitButton className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#1f1f1f] shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-transform hover:scale-105 active:scale-95 disabled:opacity-60">
              <GoogleLogo />
              <span className="sr-only">{cadastro ? "Criar conta com Google" : "Entrar com Google"}</span>
            </SubmitButton>
          </form>
        </div>
      )}

      <p className="text-center text-sm text-muted">
        {cadastro ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link
          href={`/login?${cadastro ? "" : "modo=cadastro&"}next=${encodeURIComponent(next)}`}
          className="font-semibold text-brand"
        >
          {cadastro ? "Entrar" : "Criar conta"}
        </Link>
      </p>
      <p className="text-center text-xs text-muted">
        Ao continuar, você concorda com a{" "}
        <Link href="/privacidade" className="underline">
          Política de Privacidade
        </Link>
        .
      </p>
    </main>
  );
}

function GoogleLogo() {
  return (
    <svg width="26" height="26" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
