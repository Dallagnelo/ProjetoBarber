"use client";

import { useRef, useState } from "react";
import { ImageIcon } from "@/components/icons";

const MAX = 1200;

/** Escolhe a foto, mostra a previa e reduz no navegador (max 1200px, WEBP) antes de enviar. */
export function ImageInput({ current }: { current: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(current);
  const [busy, setBusy] = useState(false);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.85));
      if (blob && input.current) {
        const small = new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" });
        const dt = new DataTransfer();
        dt.items.add(small);
        input.current.files = dt.files;
        setPreview(URL.createObjectURL(small));
      } else {
        setPreview(URL.createObjectURL(file));
      }
    } catch {
      // navegador sem suporte: envia o arquivo original
      setPreview(URL.createObjectURL(file));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-4">
      <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-card text-line-2">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Prévia da foto" className="h-full w-full object-cover" />
        ) : (
          <ImageIcon size={32} />
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="btn-ghost cursor-pointer self-start">
          {busy ? "Preparando..." : preview ? "Trocar foto" : "Escolher foto"}
          <input
            ref={input}
            type="file"
            name="image"
            accept="image/jpeg,image/png,image/webp"
            onChange={onChange}
            className="sr-only"
          />
        </label>
        <span className="text-xs text-muted">JPG, PNG ou WEBP. Foto quadrada fica melhor.</span>
      </div>
    </div>
  );
}
