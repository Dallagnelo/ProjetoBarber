"use client";

import { useFormStatus } from "react-dom";

/** Botao de envio que mostra estado de carregamento e evita clique duplo */
export function SubmitButton({
  children,
  pendingText,
  className = "btn-primary",
  confirm,
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={className}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
          {pendingText ?? "Salvando..."}
        </>
      ) : (
        children
      )}
    </button>
  );
}
