"use client";

import { useEffect, useState, useTransition } from "react";
import { submitReview } from "./actions";

export function ReviewForm({ appointmentId, autoFocus }: { appointmentId: string; autoFocus: boolean }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (autoFocus) document.getElementById(`avaliar-${appointmentId}`)?.scrollIntoView({ block: "center" });
  }, [autoFocus, appointmentId]);

  if (sent) return <p className="text-[13px] font-semibold text-brand">Obrigado pela avaliação!</p>;

  return (
    <div
      id={`avaliar-${appointmentId}`}
      className={`flex scroll-mt-6 flex-col gap-2.5 rounded-2xl border p-3.5 ${autoFocus ? "border-brand bg-brand-tint" : "border-line"}`}
    >
      <span className="text-[13px] font-semibold">Como foi o atendimento?</span>
      <div className="flex gap-1" role="radiogroup" aria-label="Nota">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
            onClick={() => setRating(n)}
            className={`text-[30px] leading-none ${n <= rating ? "text-brand" : "text-line-2"}`}
          >
            ★
          </button>
        ))}
      </div>
      {rating > 0 && (
        <>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={500}
            placeholder="Quer deixar um comentário? (opcional)"
            className="field h-[70px] resize-none"
          />
          {error && <p className="text-[13px] text-red-400">{error}</p>}
          <button
            type="button"
            className="btn-primary-sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await submitReview(appointmentId, rating, comment);
                if (res.error) setError(res.error);
                else setSent(true);
              })
            }
          >
            {pending ? "Enviando..." : "Enviar avaliação"}
          </button>
        </>
      )}
    </div>
  );
}
