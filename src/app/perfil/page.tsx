import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Suspense } from "react";
import { Alert, Avatar } from "@/components/ui";
import { BottomNav, MobileShell } from "@/components/shell";
import { LogoutIcon } from "@/components/icons";
import { PushCard } from "@/components/push";
import { requireUser } from "@/lib/auth";
import { updateProfile } from "./actions";

export default function PerfilPage({ searchParams }: PageProps<"/perfil">) {
  return (
    <MobileShell active="perfil" size="narrow">
      <Suspense fallback={<main className="flex-1 px-5 py-7 text-muted">Carregando...</main>}>
        <Content searchParams={searchParams} />
      </Suspense>
      <BottomNav active="perfil" />
    </MobileShell>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/perfil">, "searchParams">) {
  const params = await searchParams;
  const { profile } = await requireUser("/perfil");
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pb-4 pt-7 lg:pt-4">
      <h1 className="font-display m-0 text-[44px] leading-[0.95]">MEU PERFIL</h1>
      {params.ok === "1" && <Alert kind="ok">Dados atualizados.</Alert>}
      {params.ok === "senha" && <Alert kind="ok">Senha alterada com sucesso.</Alert>}
      <div className="flex items-center gap-3.5">
        <Avatar name={profile.full_name || "?"} active />
        <div className="flex flex-col">
          <b className="text-lg">{profile.full_name || "Sem nome"}</b>
          <span className="text-[13px] text-muted">
            {profile.role === "admin" ? "Administrador" : profile.role === "barber" ? "Barbeiro" : "Cliente"}
          </span>
        </div>
      </div>

      <PushCard />

      <form action={updateProfile} className="flex flex-col gap-3">
        <label className="flex flex-col gap-2">
          <span className="label">Nome</span>
          <input name="full_name" defaultValue={profile.full_name} required className="field" />
        </label>
        <label className="flex flex-col gap-2">
          <span className="label">WhatsApp</span>
          <input name="phone" type="tel" defaultValue={profile.phone ?? ""} className="field" />
        </label>
        <SubmitButton className="btn-primary-sm self-start">Salvar</SubmitButton>
      </form>

      {profile.role !== "client" && (
        <Link href="/admin" className="btn-ghost">
          Abrir painel da barbearia
        </Link>
      )}

      <form action="/auth/sair" method="post" className="mt-auto lg:mt-6">
        <button className="btn-ghost w-full text-bad">
          <LogoutIcon size={18} />
          Sair da conta
        </button>
      </form>
    </main>
  );
}
