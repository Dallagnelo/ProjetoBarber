import Link from "next/link";
import { LogoMark } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-5">
      <LogoMark size={48} />
      <h1 className="font-display m-0 text-[44px] leading-[0.95]">
        PÁGINA NÃO
        <br />
        ENCONTRADA
      </h1>
      <p className="text-muted">O endereço pode ter mudado ou não existe mais.</p>
      <Link href="/" className="btn-primary">
        Ir para o início
      </Link>
    </main>
  );
}
