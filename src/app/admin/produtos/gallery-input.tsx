"use client";

import { useRef, useState } from "react";
import { CloseIcon, PlusIcon } from "@/components/icons";

const MAX = 1200;
const LIMIT = 8;

async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" }) : file;
  } catch {
    return file;
  }
}

/** Fotos extras do produto: mostra as atuais (marcar para remover) e adiciona novas, reduzidas no navegador. */
export function GalleryInput({ current }: { current: { path: string; url: string }[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const kept = current.filter((c) => !removed.includes(c.path));
  const room = LIMIT - kept.length - added.length;

  function sync(list: { file: File }[]) {
    if (!input.current) return;
    const dt = new DataTransfer();
    list.forEach((a) => dt.items.add(a.file));
    input.current.files = dt.files;
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []).slice(0, Math.max(0, room));
    e.target.value = "";
    if (!picked.length) return;
    setBusy(true);
    const small = await Promise.all(picked.map(shrink));
    const next = [...added, ...small.map((file) => ({ file, url: URL.createObjectURL(file) }))];
    setAdded(next);
    sync(next);
    setBusy(false);
  }

  function dropNew(i: number) {
    const next = added.filter((_, j) => j !== i);
    setAdded(next);
    sync(next);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="label">Mais fotos (até {LIMIT})</span>
      <div className="flex flex-wrap gap-2">
        {kept.map((c) => (
          <Thumb key={c.path} url={c.url} onRemove={() => setRemoved((r) => [...r, c.path])} />
        ))}
        {added.map((a, i) => (
          <Thumb key={a.url} url={a.url} onRemove={() => dropNew(i)} isNew />
        ))}
        {room > 0 && (
          <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-line-2 text-[11px] text-muted hover:border-muted">
            <PlusIcon size={18} />
            {busy ? "..." : "Foto"}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={onPick} className="sr-only" />
          </label>
        )}
      </div>
      {/* arquivos novos ja reduzidos vao neste campo */}
      <input ref={input} type="file" name="gallery" multiple className="hidden" />
      {removed.map((p) => (
        <input key={p} type="hidden" name="gallery_remove" value={p} />
      ))}
      <span className="text-xs text-muted">Aparecem quando o cliente toca no produto.</span>
    </div>
  );
}

function Thumb({ url, onRemove, isNew = false }: { url: string; onRemove: () => void; isNew?: boolean }) {
  return (
    <span className={`relative h-16 w-16 overflow-hidden rounded-xl border ${isNew ? "border-brand" : "border-line"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="h-full w-full object-cover" />
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remover foto"
        className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink/85 text-bone"
      >
        <CloseIcon size={12} />
      </button>
    </span>
  );
}
