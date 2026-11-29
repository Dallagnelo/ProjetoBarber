"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { markAllRead } from "./actions";

/** Ao abrir a caixa, marca tudo como lido (o destaque continua ate a proxima visita) */
export function MarkRead({ unread }: { unread: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!unread) return;
    markAllRead().then(() => router.refresh());
    // so na abertura da tela
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
