"use client";

import Link from "next/link";
import { useEffect } from "react";
import { LogoMark } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-5">
      <LogoMark size={48} />
      <h1 className="font-display m-0 text-[44px] leading-[0.95]">
        ALGO DEU
        <br />
        ERRADO
      </h1>
      <p className="text-muted">Não conseguimos carregar esta página. Tente de novo em alguns segundos.</p>
      <div className="flex gap-2">
        <button type="button" onClick={reset} className="btn-primary-sm flex-1">
          Tentar de novo
        </button>
        <Link href="/" className="btn-ghost flex-1">
          Ir para o início
        </Link>
      </div>
    </main>
  );
}
