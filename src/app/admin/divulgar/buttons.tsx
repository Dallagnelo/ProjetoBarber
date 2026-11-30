"use client";

import { useState } from "react";

export function CopyButton({ text, small = false }: { text: string; small?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={small ? "self-start text-[13px] font-semibold text-brand" : "btn-primary-sm"}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
    >
      {copied ? "Copiado!" : "Copiar link"}
    </button>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="btn-ghost h-9" onClick={() => window.print()}>
      Imprimir
    </button>
  );
}
