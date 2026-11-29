import { Suspense } from "react";
import { Alert } from "@/components/ui";
import { MobileShell } from "@/components/shell";
import { SubmitButton } from "@/components/submit-button";
import { updatePassword } from "../login/actions";

export default function NovaSenhaPage({ searchParams }: PageProps<"/nova-senha">) {
  return (
    <MobileShell size="narrow">
      <main className="flex flex-1 flex-col gap-6 px-5 pb-6 pt-7 lg:pt-10">
        <h1 className="font-display m-0 text-[44px] leading-[0.95]">
          CRIE UMA
          <br />
          NOVA SENHA
        </h1>
        <Suspense>
          <ErrorMsg searchParams={searchParams} />
        </Suspense>
        <form action={updatePassword} className="flex flex-col gap-3">
          <label className="flex flex-col gap-2">
            <span className="label">Nova senha</span>
            <input name="password" type="password" autoComplete="new-password" minLength={6} required className="field" />
          </label>
          <label className="flex flex-col gap-2">
            <span className="label">Repita a nova senha</span>
            <input name="confirm" type="password" autoComplete="new-password" minLength={6} required className="field" />
          </label>
          <SubmitButton className="btn-primary mt-2">Salvar nova senha</SubmitButton>
        </form>
      </main>
    </MobileShell>
  );
}

async function ErrorMsg({ searchParams }: Pick<PageProps<"/nova-senha">, "searchParams">) {
  const p = await searchParams;
  return typeof p.erro === "string" ? <Alert kind="error">{p.erro}</Alert> : null;
}
