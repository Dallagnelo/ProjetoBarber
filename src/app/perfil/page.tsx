import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { Suspense } from "react";
import { Alert, Avatar } from "@/components/ui";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { PhoneInput } from "@/components/phone-input";
import { LockIcon, LogoutIcon, NextIcon } from "@/components/icons";
import { PushCard } from "@/components/push";
import { requireUser } from "@/lib/auth";
import { updateProfile } from "./actions";
import { PageSkeleton } from "@/components/skeleton";

export default function PerfilPage({ searchParams }: PageProps<"/perfil">) {
  return (
    <MobileShell active="perfil" size="narrow">
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
      <BottomNav active="perfil" />
    </MobileShell>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/perfil">, "searchParams">) {
  const params = await searchParams;
  const { supabase, userId, profile, email } = await requireUser("/perfil");
  const { data: wa } = await supabase.from("profiles").select("whatsapp_opt_in").eq("id", userId).maybeSingle();
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pb-4 pt-7 lg:pt-4">
      <h1 className="sr-only">Meu perfil</h1>
      {params.ok === "1" && <Alert kind="ok">Dados atualizados.</Alert>}
      {params.ok === "senha" && <Alert kind="ok">Senha alterada com sucesso.</Alert>}
      <div className="flex items-center gap-3.5">
        <Avatar name={profile.full_name || "?"} active />
        <div className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-lg">{profile.full_name || "Sem nome"}</b>
          <span className="truncate text-[13px] text-muted">
            {email ?? (profile.role === "admin" ? "Administrador" : profile.role === "barber" ? "Barbeiro" : "Cliente")}
          </span>
        </div>
        <NotificationBell className="lg:hidden" />
      </div>

      <PushCard />

      <form action={updateProfile} className="flex flex-col gap-3">
        <label className="flex flex-col gap-2">
          <span className="label">Nome</span>
          <input name="full_name" defaultValue={profile.full_name} required className="field" />
        </label>
        <label className="flex flex-col gap-2">
          <span className="label">WhatsApp</span>
          <PhoneInput name="phone" defaultValue={profile.phone} />
        </label>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="whatsapp_opt_in"
            defaultChecked={wa?.whatsapp_opt_in ?? false}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#FFC700]"
          />
          <span className="flex flex-col gap-0.5">
            <span>Quero receber lembretes do meu horário pelo WhatsApp</span>
            <span className="text-xs text-muted">Só lembretes. Você pode desmarcar quando quiser.</span>
          </span>
        </label>
        <SubmitButton className="btn-primary-sm self-start">Salvar</SubmitButton>
      </form>

      <Link href="/nova-senha?de=perfil" className="card flex items-center gap-3 px-4 py-3.5 hover:border-line-2">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-line text-muted">
          <LockIcon size={20} />
        </span>
        <span className="flex flex-1 flex-col">
          <b className="text-[15px]">Trocar senha</b>
          <span className="text-[13px] text-muted">Crie uma senha nova para entrar</span>
        </span>
        <NextIcon size={18} className="text-faint" />
      </Link>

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
