import Link from "next/link";
import { CloseIcon } from "./icons";
import { ModalBehavior } from "./modal-behavior";
import { Alert } from "./ui";

/**
 * Modal controlado pela URL (ex.: ?novo=1). Fechar = voltar para closeHref.
 * No celular abre como folha que sobe de baixo; em telas maiores, centralizado.
 */
export function Modal({
  title,
  eyebrow,
  closeHref,
  error,
  size = "md",
  children,
}: {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  closeHref: string;
  error?: string;
  size?: "md" | "lg";
  children: React.ReactNode;
}) {
  const id = "modal-panel";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <Link
        href={closeHref}
        scroll={false}
        tabIndex={-1}
        aria-hidden="true"
        className="modal-backdrop absolute inset-0 bg-black/75 backdrop-blur-[2px]"
      />
      <div
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
        className={`modal-panel relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-ink-2 shadow-[0_24px_80px_rgba(0,0,0,0.6)] outline-none sm:rounded-[28px] ${
          size === "lg" ? "sm:max-w-4xl" : "sm:max-w-lg"
        }`}
      >
        <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line-2 sm:hidden" />
        <header className="flex items-start justify-between gap-4 px-5 pb-3 pt-3 sm:px-6 sm:pt-6">
          <div className="flex min-w-0 flex-col gap-1">
            {typeof eyebrow === "string" ? (
              <span className="eyebrow text-brass">{eyebrow}</span>
            ) : (
              eyebrow && <div className="self-start">{eyebrow}</div>
            )}
            <h2 id="modal-title" className="m-0 text-[24px] font-bold leading-tight tracking-[-0.01em]">
              {title}
            </h2>
          </div>
          <Link
            href={closeHref}
            scroll={false}
            aria-label="Fechar"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-muted transition-colors hover:text-bone"
          >
            <CloseIcon size={18} />
          </Link>
        </header>
        <div className="flex flex-col gap-4 overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-2 sm:px-6 sm:pb-6">
          {error && <Alert kind="error">{error}</Alert>}
          {children}
        </div>
      </div>
      <ModalBehavior closeHref={closeHref} id={id} />
    </div>
  );
}
