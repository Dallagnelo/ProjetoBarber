import Link from "next/link";
import { Suspense } from "react";
import { BottomNav, MobileShell, NotificationBell } from "@/components/shell";
import { ProductCard } from "@/components/product-card";
import { BagIcon } from "@/components/icons";
import { getSession, getShop } from "@/lib/auth";
import { PageSkeleton } from "@/components/skeleton";

// dado critico (horarios, estoque, pedidos): nunca reaproveita a versao guardada no aparelho
export const unstable_dynamicStaleTime = 0;

export default function ProdutosPage({ searchParams }: PageProps<"/produtos">) {
  return (
    <MobileShell active="produtos">
      <Suspense fallback={<PageSkeleton />}>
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
      .select("id, name, description, category_id, price_cents, image_path, in_stock, track_stock, stock_qty, product_categories(name)")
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
      <header className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="eyebrow text-brand">{shop.name.toUpperCase()}</span>
          <h1 className="m-0 text-xl font-bold">Produtos</h1>
        </div>
        <div className="flex items-center gap-3">
          {all.length > 0 && (
            <span className="text-[13px] text-muted">
              {list.length} {list.length === 1 ? "item" : "itens"}
            </span>
          )}
          <NotificationBell className="lg:hidden" />
        </div>
      </header>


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
