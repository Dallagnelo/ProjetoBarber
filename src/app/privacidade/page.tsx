import Link from "next/link";
import { Suspense } from "react";
import { MobileShell } from "@/components/shell";
import { BackIcon } from "@/components/icons";
import { getShop } from "@/lib/auth";
import { PageSkeleton } from "@/components/skeleton";

export const metadata = { title: "Política de Privacidade" };

export default function PrivacidadePage() {
  return (
    <MobileShell size="medium">
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </MobileShell>
  );
}

async function Content() {
  const shop = await getShop();
  const contato = shop.phone ? `pelo telefone/WhatsApp ${shop.phone}` : "diretamente na barbearia";
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pb-10 pt-7 text-[15px] leading-relaxed lg:pt-4">
      <Link
        href="/"
        aria-label="Voltar"
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
      >
        <BackIcon size={20} />
      </Link>
      <h1 className="font-display m-0 text-[40px] leading-[0.95]">
        POLÍTICA DE
        <br />
        PRIVACIDADE
      </h1>
      <p className="text-muted">Última atualização: 29 de novembro de 2026.</p>

      <Section title="Quem somos">
        Este app é da {shop.name}
        {shop.address ? `, ${shop.address}` : ""}. Ele serve para você agendar horários, acompanhar seus atendimentos e
        ver nossos produtos.
      </Section>

      <Section title="Quais dados coletamos">
        <ul className="m-0 list-disc pl-5">
          <li>Nome, e-mail e telefone/WhatsApp que você informa no cadastro (ou que o Google compartilha quando você entra com a conta Google: nome e e-mail).</li>
          <li>Seus agendamentos: serviços, barbeiro, data, horário, observações, faltas e cancelamentos.</li>
          <li>Avaliações e comentários que você enviar.</li>
          <li>Se você permitir notificações, um identificador técnico do seu aparelho para enviar os lembretes.</li>
        </ul>
      </Section>

      <Section title="Para que usamos">
        Para criar e gerenciar seus agendamentos, enviar lembretes e avisos (por exemplo, quando abre uma vaga na lista de
        espera), entrar em contato sobre seu horário e melhorar nosso atendimento. Não vendemos nem alugamos seus dados.
      </Section>

      <Section title="Com quem compartilhamos">
        Só com os serviços que fazem o app funcionar: Supabase (banco de dados e login), Vercel (hospedagem do site) e,
        se você escolher, Google (login). Os barbeiros e a administração da barbearia veem os dados necessários para
        atender você.
      </Section>

      <Section title="Por quanto tempo guardamos">
        Enquanto você tiver conta no app. Você pode pedir a exclusão a qualquer momento e apagaremos seus dados, exceto o
        que a lei exigir guardar.
      </Section>

      <Section title="Seus direitos (LGPD)">
        Você pode pedir acesso, correção ou exclusão dos seus dados, e desativar as notificações quando quiser no seu
        perfil. Para qualquer pedido, fale com a gente {contato}.
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 text-[17px] font-bold text-brand">{title}</h2>
      <div className="text-[#DDD6C9]">{children}</div>
    </section>
  );
}
