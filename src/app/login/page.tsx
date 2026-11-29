import Link from "next/link";
import { Suspense } from "react";
import { signIn, signUp } from "./actions";

const input = "w-full rounded-lg border border-current/20 bg-transparent px-3 py-2";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense>
      <LoginForm searchParams={searchParams} />
    </Suspense>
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
    <main className="mx-auto w-full max-w-sm flex-1 px-4 py-10">
      <Link href="/" className="text-sm underline">
        Voltar
      </Link>
      <h1 className="mb-6 mt-4 text-2xl font-bold">{cadastro ? "Criar conta" : "Entrar"}</h1>

      {erro && <p className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-600">{erro}</p>}
      {aviso && <p className="mb-4 rounded-lg bg-green-500/10 p-3 text-sm text-green-700">{aviso}</p>}

      <form action={cadastro ? signUp : signIn} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        {cadastro && (
          <>
            <input name="full_name" placeholder="Nome completo" required className={input} />
            <input name="phone" type="tel" placeholder="WhatsApp" className={input} />
          </>
        )}
        <input name="email" type="email" placeholder="E-mail" required className={input} />
        <input
          name="password"
          type="password"
          placeholder="Senha"
          minLength={6}
          required
          className={input}
        />
        <button className="rounded-lg bg-foreground px-4 py-2 font-semibold text-background">
          {cadastro ? "Criar conta" : "Entrar"}
        </button>
      </form>

      <p className="mt-6 text-sm">
        {cadastro ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link
          href={`/login?${cadastro ? "" : "modo=cadastro&"}next=${encodeURIComponent(next)}`}
          className="underline"
        >
          {cadastro ? "Entrar" : "Criar conta"}
        </Link>
      </p>
    </main>
  );
}
