"use client";

import { useRef, useState } from "react";
import { ImageIcon } from "@/components/icons";

/** Fotos do produto: arrastar para o lado no celular, miniaturas para escolher. */
export function Gallery({ images, alt, dim }: { images: string[]; alt: string; dim: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  function go(i: number) {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }

  if (!images.length) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-[24px] border border-line bg-card text-line-2">
        <ImageIcon size={56} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-[24px] border border-line bg-card">
        <div
          ref={track}
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="flex aspect-square snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt={images.length > 1 ? `${alt}, foto ${i + 1} de ${images.length}` : alt}
              loading={i === 0 ? "eager" : "lazy"}
              className={`h-full w-full shrink-0 snap-center object-cover ${dim ? "opacity-50 grayscale" : ""}`}
            />
          ))}
        </div>
        {images.length > 1 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-ink/75 px-2.5 py-1 text-xs font-semibold text-bone backdrop-blur">
            {index + 1}/{images.length}
          </span>
        )}
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => go(i)}
              aria-label={`Ver foto ${i + 1}`}
              aria-current={i === index}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${
                i === index ? "border-brand" : "border-transparent opacity-60"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
