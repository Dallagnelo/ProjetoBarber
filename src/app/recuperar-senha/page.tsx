import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/ui";
import { MobileShell } from "@/components/shell";
import { BackIcon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { requestReset } from "../login/actions";

export default function RecuperarSenhaPage({ searchParams }: PageProps<"/recuperar-senha">) {
  return (
    <MobileShell size="narrow">
      <main className="flex flex-1 flex-col gap-6 px-5 pb-6 pt-7 lg:pt-10">
        <Link
          href="/login"
          aria-label="Voltar"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
        >
          <BackIcon size={20} />
        </Link>
        <h1 className="font-display m-0 text-[44px] leading-[0.95]">
          ESQUECEU
          <br />
          A SENHA?
        </h1>
        <p className="text-muted">Digite seu e-mail e enviamos um link para você criar uma nova senha.</p>
        <Suspense>
          <ErrorMsg searchParams={searchParams} />
        </Suspense>
        <form action={requestReset} className="flex flex-col gap-3">
          <label className="flex flex-col gap-2">
            <span className="label">E-mail</span>
            <input name="email" type="email" autoComplete="email" required className="field" />
          </label>
          <SubmitButton className="btn-primary mt-2" pendingText="Enviando...">
            Enviar link
          </SubmitButton>
        </form>
      </main>
    </MobileShell>
  );
}

async function ErrorMsg({ searchParams }: Pick<PageProps<"/recuperar-senha">, "searchParams">) {
  const p = await searchParams;
  return typeof p.erro === "string" ? <Alert kind="error">{p.erro}</Alert> : null;
}
