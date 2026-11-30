"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFormStatus } from "react-dom";

/**
 * Botao de envio que mostra estado de carregamento e evita clique duplo.
 * Com `confirm`, pergunta antes numa janela no visual do app (no lugar da caixinha do navegador).
 */
export function SubmitButton({
  children,
  pendingText,
  className = "btn-primary",
  confirm,
  confirmLabel = "Confirmar",
  cancelLabel = "Voltar",
  danger = false,
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  confirm?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}) {
  const { pending } = useFormStatus();
  const [asking, setAsking] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={ref}
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className={className}
        onClick={(e) => {
          if (confirm) {
            e.preventDefault();
            setAsking(true);
          }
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
      {asking && confirm && (
        <ConfirmDialog
          text={confirm}
          confirmLabel={confirmLabel}
          cancelLabel={cancelLabel}
          danger={danger}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            const btn = ref.current;
            btn?.form?.requestSubmit(btn);
          }}
        />
      )}
    </>
  );
}

function ConfirmDialog({
  text,
  confirmLabel,
  cancelLabel,
  danger,
  onCancel,
  onConfirm,
}: {
  text: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onCancel]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div aria-hidden="true" onClick={onCancel} className="modal-backdrop absolute inset-0 bg-black/75 backdrop-blur-[2px]" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-text"
        className="modal-panel relative flex w-full flex-col gap-5 rounded-t-[28px] border border-line bg-ink-2 px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3 shadow-[0_24px_80px_rgba(0,0,0,0.6)] sm:max-w-sm sm:rounded-[28px] sm:p-6"
      >
        <span aria-hidden="true" className="mx-auto h-1 w-10 shrink-0 rounded-full bg-line-2 sm:hidden" />
        <p id="confirm-text" className="m-0 text-center text-[17px] font-bold leading-snug">
          {text}
        </p>
        <div className="flex flex-col gap-2">
          <button
            ref={okRef}
            type="button"
            onClick={onConfirm}
            className={
              danger
                ? "flex h-12 items-center justify-center rounded-2xl bg-bad text-[15px] font-bold text-ink transition-opacity hover:opacity-90"
                : "btn-primary h-12 text-[15px]"
            }
          >
            {confirmLabel}
          </button>
          <button type="button" onClick={onCancel} className="btn-ghost h-12">
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
