import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Suspense } from "react";
import { Alert, LogoMark } from "@/components/ui";
import { MobileShell } from "@/components/shell";
import { BackIcon } from "@/components/icons";
import { signIn, signUp } from "./actions";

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

      <p className="text-center text-sm text-muted">
        {cadastro ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link
          href={`/login?${cadastro ? "" : "modo=cadastro&"}next=${encodeURIComponent(next)}`}
          className="font-semibold text-brand"
        >
          {cadastro ? "Entrar" : "Criar conta"}
        </Link>
      </p>
    </main>
  );
}
