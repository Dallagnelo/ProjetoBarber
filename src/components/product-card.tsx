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
  const initials = product.name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <article className="card flex flex-col overflow-hidden rounded-[20px] transition-colors hover:border-line-2">
      <Link
        href={`/produtos/${product.id}`}
        aria-label={`Ver ${product.name}`}
        className="flex flex-1 flex-col"
      >
        <div className="relative aspect-square bg-ink-2">
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={img}
              alt={product.name}
              loading="lazy"
              className={`h-full w-full object-cover ${product.in_stock ? "" : "opacity-50 grayscale"}`}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-line-2">
              <ImageIcon size={40} />
            </span>
          )}
          {!product.in_stock && (
            <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-xs font-bold text-bad">
              Esgotado
            </span>
          )}
          {fewLeft && (
            <span className="absolute bottom-3 left-3 rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-ink">
              {product.stock_qty === 1 ? "Última unidade" : "Últimas unidades"}
            </span>
          )}
          {product.category && product.in_stock && (
            <span className="absolute left-3 top-3 rounded-full bg-ink/80 px-2.5 py-1 text-xs font-semibold text-bone backdrop-blur">
              {product.category}
            </span>
          )}
        </div>
        {/* nome e descricao com no maximo 2 linhas cada e altura fixa: os cards ficam alinhados, sem buraco */}
        <div className="flex min-h-[94px] flex-col gap-1.5 px-3.5 pt-3.5 lg:px-4 lg:pt-4">
          <b className="line-clamp-2 text-[15px] leading-snug">{product.name}</b>
          {product.description && (
            <p className="line-clamp-2 text-[13px] leading-snug text-muted">{product.description}</p>
          )}
        </div>
      </Link>
      <div className="flex flex-col gap-1.5 px-3.5 pb-3.5 lg:px-4 lg:pb-4">
        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-base font-bold text-brand">
            {formatPrice(product.price_cents)}
          </span>
          {link && product.in_stock && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Pedir ${product.name} pelo WhatsApp`}
              className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 text-[13px] font-bold text-ink hover:bg-brand-hover"
            >
              <BagIcon size={16} />
              Quero
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
