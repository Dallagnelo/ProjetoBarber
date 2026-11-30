import Link from "next/link";
import { Suspense } from "react";
import { BottomNav, MobileShell } from "@/components/shell";
import { ProductCard } from "@/components/product-card";
import { BagIcon } from "@/components/icons";
import { getSession, getShop } from "@/lib/auth";

export default function ProdutosPage({ searchParams }: PageProps<"/produtos">) {
  return (
    <MobileShell active="produtos">
      <Suspense fallback={<main className="flex-1 px-5 py-7 text-muted">Carregando...</main>}>
        <Content searchParams={searchParams} />
      </Suspense>
      <BottomNav active="produtos" />
    </MobileShell>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/produtos">, "searchParams">) {
  const params = await searchParams;
  const cat = typeof params.categoria === "string" ? params.categoria : null;
  const [{ supabase }, shop] = await Promise.all([getSession(), getShop()]);
  const [{ data }, { data: cats }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, description, category_id, price_cents, image_path, in_stock, product_categories(name)")
      .eq("active", true)
      .order("in_stock", { ascending: false })
      .order("sort_order")
      .order("name"),
    // so vem as categorias visiveis (regra do banco)
    supabase.from("product_categories").select("id, name").order("sort_order").order("name"),
  ]);
  const all = (data ?? []).map((p) => ({ ...p, category: p.product_categories?.name ?? null }));
  const categories = (cats ?? []).filter((c) => all.some((p) => p.category_id === c.id));
  const list = cat ? all.filter((p) => p.category_id === cat) : all;

  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pb-10 pt-6 lg:pt-4">
      <header className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="eyebrow text-brand">{shop.name.toUpperCase()}</span>
          <h1 className="m-0 text-xl font-bold">Produtos</h1>
        </div>
        {all.length > 0 && (
          <span className="pb-0.5 text-[13px] text-muted">
            {list.length} {list.length === 1 ? "item" : "itens"}
          </span>
        )}
      </header>

      {all.length > 0 && shop.phone && (
      <div className="flex items-center gap-3 rounded-2xl border border-brand/25 bg-brand-tint px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-ink">
          <BagIcon size={18} />
        </span>
        <p className="m-0 text-[13px] leading-snug text-[#D6D0BA]">
          Toque no produto para ver fotos e detalhes. Em <b className="text-brand">Quero</b>, você pede pelo WhatsApp e retira na barbearia.
        </p>
      </div>
      )}

      {categories.length > 0 && (
        <nav aria-label="Categorias" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
          {[{ id: null, name: "Todos" }, ...categories].map((c) => (
            <Link
              key={c.id ?? "todos"}
              href={c.id ? `/produtos?categoria=${c.id}` : "/produtos"}
              scroll={false}
              aria-current={cat === c.id ? "page" : undefined}
              className={`flex h-9 shrink-0 items-center rounded-full px-4 text-[13px] transition-colors ${
                cat === c.id ? "bg-bone font-bold text-ink" : "bg-card font-semibold text-muted hover:text-bone"
              }`}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      {list.length ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-4">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} shopPhone={shop.phone} />
          ))}
        </div>
      ) : (
        <div className="card flex flex-col items-center gap-2 rounded-[20px] p-8 text-center">
          <span className="text-line-2">
            <BagIcon size={36} />
          </span>
          <p className="m-0 text-sm text-muted">Em breve, produtos por aqui.</p>
        </div>
      )}
    </main>
  );
}
