import Link from "next/link";
import { BagIcon, ImageIcon } from "./icons";
import { formatPrice, whatsappLink } from "@/lib/format";
import { productImageUrl } from "@/lib/products";
import { FEW_LEFT } from "@/lib/stock";

export type ProductView = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price_cents: number;
  image_path: string | null;
  in_stock: boolean;
  track_stock?: boolean;
  stock_qty?: number;
};

export function ProductCard({
  product,
  shopPhone,
}: {
  product: ProductView;
  shopPhone: string | null;
}) {
  const img = productImageUrl(product.image_path);
  const fewLeft = product.in_stock && product.track_stock && (product.stock_qty ?? 0) <= FEW_LEFT;
  const msg = `Olá! Tenho interesse no produto ${product.name} (${formatPrice(product.price_cents)}). Está disponível?`;
  const link = shopPhone ? whatsappLink(shopPhone, msg) : null;
  const href = `/produtos/${product.id}`;
  const framed = process.env.NEXT_PUBLIC_CARD === "B";

  return (
    <article
      className={`group flex min-w-0 flex-col gap-2.5 ${framed ? "rounded-[20px] border border-line bg-card p-2 pb-3" : ""}`}
    >
      <div className={`relative aspect-square overflow-hidden bg-card ${framed ? "rounded-[14px]" : "rounded-[18px]"}`}>
        <Link href={href} aria-label={`Ver ${product.name}`} className="block h-full w-full">
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={img}
              alt={product.name}
              loading="lazy"
              className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                product.in_stock ? "" : "opacity-50 grayscale"
              }`}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-line-2">
              <ImageIcon size={36} />
            </span>
          )}
        </Link>
        {!product.in_stock ? (
          <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-ink/90 px-2 py-0.5 text-[11px] font-bold text-bad">
            Esgotado
          </span>
        ) : (
          fewLeft && (
            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-ink/90 px-2 py-0.5 text-[11px] font-bold text-brand">
              {product.stock_qty === 1 ? "Última unidade" : "Últimas unidades"}
            </span>
          )
        )}
        {link && product.in_stock && (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Pedir ${product.name} pelo WhatsApp`}
            className="absolute bottom-2 right-2 flex h-9 items-center gap-1.5 rounded-full bg-brand pl-2.5 pr-3.5 text-[13px] font-bold text-ink shadow-[0_4px_14px_rgba(0,0,0,0.35)] transition-transform hover:bg-brand-hover active:scale-95"
          >
            <BagIcon size={16} />
            Quero
          </a>
        )}
      </div>
      <Link href={href} tabIndex={-1} aria-hidden="true" className={`flex flex-col gap-0.5 ${framed ? "px-1.5" : "px-0.5"}`}>
        {product.category && (
          <span className="truncate text-[11px] font-semibold uppercase tracking-[0.8px] text-muted">{product.category}</span>
        )}
        <b className="line-clamp-2 text-[14px] font-semibold leading-snug">{product.name}</b>
        <span className="mt-0.5 text-[15px] font-bold text-brand">{formatPrice(product.price_cents)}</span>
      </Link>
    </article>
  );
}
