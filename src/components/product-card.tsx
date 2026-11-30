import { BagIcon, PlusIcon } from "./icons";
import { formatPrice, whatsappLink } from "@/lib/format";
import { productImageUrl } from "@/lib/products";

export type ProductView = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price_cents: number;
  image_path: string | null;
  in_stock: boolean;
};

export function ProductCard({ product, shopPhone }: { product: ProductView; shopPhone: string | null }) {
  const img = productImageUrl(product.image_path);
  const msg = `Olá! Tenho interesse no produto ${product.name} (${formatPrice(product.price_cents)}). Está disponível?`;
  const link = shopPhone ? whatsappLink(shopPhone, msg) : null;
  const initials = product.name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <article className="group relative flex flex-col gap-2.5">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[18px] border border-line bg-card">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img}
            alt={product.name}
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
              product.in_stock ? "" : "opacity-40 grayscale"
            }`}
          />
        ) : (
          <span className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[radial-gradient(circle_at_30%_20%,#2a2410,transparent_60%)]">
            <span className="font-display text-[44px] leading-none text-brand/70">{initials}</span>
            <BagIcon size={18} className="text-line-2" />
          </span>
        )}
        {!product.in_stock ? (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-bold text-bad backdrop-blur">
            Esgotado
          </span>
        ) : (
          product.category && (
            <span className="absolute left-2.5 top-2.5 max-w-[80%] truncate rounded-full bg-ink/70 px-2.5 py-1 text-[11px] font-semibold text-bone backdrop-blur">
              {product.category}
            </span>
          )
        )}
        {link && product.in_stock && (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Pedir ${product.name} pelo WhatsApp`}
            className="absolute bottom-2.5 right-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-brand text-ink shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95"
          >
            <PlusIcon size={20} strokeWidth={2.5} />
          </a>
        )}
      </div>
      <div className="flex flex-col gap-0.5 px-0.5">
        <span className="text-[15px] font-bold text-brand">{formatPrice(product.price_cents)}</span>
        <b className="line-clamp-1 text-sm font-semibold leading-snug">{product.name}</b>
        {product.description && <p className="m-0 line-clamp-1 text-xs text-muted">{product.description}</p>}
      </div>
    </article>
  );
}
