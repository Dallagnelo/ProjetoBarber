import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BottomNav, MobileShell } from "@/components/shell";
import { BackIcon, BagIcon } from "@/components/icons";
import { getSession, getShop } from "@/lib/auth";
import { formatPrice, whatsappLink } from "@/lib/format";
import { productImageUrl } from "@/lib/products";
import { FEW_LEFT } from "@/lib/stock";
import { Gallery } from "./gallery";
import { PageSkeleton } from "@/components/skeleton";

// dado critico (horarios, estoque, pedidos): nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

export default function ProdutoPage({ params }: PageProps<"/produtos/[id]">) {
  return (
    <MobileShell active="produtos" size="medium">
      <Suspense fallback={<PageSkeleton />}>
        <Content params={params} />
      </Suspense>
      <BottomNav active="produtos" />
    </MobileShell>
  );
}

async function Content({ params }: Pick<PageProps<"/produtos/[id]">, "params">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ supabase }, shop] = await Promise.all([getSession(), getShop()]);
  const { data: p } = await supabase
    .from("products")
    .select("id, name, description, price_cents, image_path, gallery_paths, in_stock, track_stock, stock_qty, product_categories(name)")
    .eq("id", id)
    .eq("active", true)
    .maybeSingle();
  if (!p) notFound();

  const images = [p.image_path, ...(p.gallery_paths ?? [])]
    .map((path) => productImageUrl(path))
    .filter((u): u is string => !!u);
  const msg = `Olá! Tenho interesse no produto ${p.name} (${formatPrice(p.price_cents)}). Está disponível?`;
  const link = whatsappLink(shop.phone, msg);

  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pb-0 pt-6 lg:pb-6 lg:pt-4">
      <Link
        href="/produtos"
        aria-label="Voltar para produtos"
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card"
      >
        <BackIcon size={20} />
      </Link>

      <Gallery images={images} alt={p.name} dim={!p.in_stock} />

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {p.product_categories?.name && (
            <span className="rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-muted">
              {p.product_categories.name}
            </span>
          )}
          {!p.in_stock && (
            <span className="rounded-full bg-bad-tint px-2.5 py-1 text-xs font-bold text-bad">Esgotado</span>
          )}
          {p.in_stock && p.track_stock && p.stock_qty <= FEW_LEFT && (
            <span className="rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-ink">
              {p.stock_qty === 1 ? "Última unidade" : `Últimas ${p.stock_qty} unidades`}
            </span>
          )}
        </div>
        <h1 className="m-0 text-2xl font-bold leading-tight">{p.name}</h1>
        <span className="text-[22px] font-bold text-brand">{formatPrice(p.price_cents)}</span>
      </section>

      {p.description && (
        <section className="flex flex-col gap-1.5">
          <h2 className="m-0 text-[13px] font-bold tracking-[1px] text-muted">DESCRIÇÃO</h2>
          <p className="m-0 whitespace-pre-line text-[15px] leading-relaxed text-[#D6D6D6]">{p.description}</p>
        </section>
      )}

      <div className="sticky bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 -mx-5 mt-auto border-t border-line bg-ink/95 px-5 pb-9 pt-3 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:pb-0">
        {p.in_stock && link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="btn-primary w-full">
            <BagIcon size={20} />
            Quero
          </a>
        ) : (
          <p className="m-0 text-center text-sm text-muted">
            {p.in_stock ? "Peça direto na barbearia." : "Produto esgotado no momento. Pergunte na barbearia quando chega."}
          </p>
        )}
        <p className="m-0 mt-2 text-center text-xs text-muted">Você pede pelo WhatsApp e retira na barbearia.</p>
      </div>
    </main>
  );
}
