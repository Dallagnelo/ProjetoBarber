"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Fecha com Esc, trava a rolagem da pagina e foca o primeiro campo do modal. */
export function ModalBehavior({ closeHref, id }: { closeHref: string; id: string }) {
  const router = useRouter();
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const box = document.getElementById(id);
    const first = box?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea, button");
    if (first && window.matchMedia("(min-width: 640px)").matches) first.focus();
    else box?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.push(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [closeHref, id, router]);
  return null;
}
