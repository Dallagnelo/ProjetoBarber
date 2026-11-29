import Link from "next/link";
import { Suspense } from "react";
import { BottomNav, MobileShell } from "@/components/shell";
import { ProductCard } from "@/components/product-card";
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
    <main className="flex flex-1 flex-col gap-5 px-5 pb-4 pt-7 lg:pt-4">
      <header className="flex flex-col gap-1.5">
        <span className="eyebrow text-brand">{shop.name.toUpperCase()}</span>
        <h1 className="font-display m-0 text-[44px] leading-[0.95] lg:text-[56px]">PRODUTOS</h1>
        <p className="text-sm text-muted">
          Leve para casa o que usamos na cadeira. Peça pelo WhatsApp e retire na barbearia.
        </p>
      </header>

      {categories.length > 0 && (
        <nav aria-label="Categorias" className="-mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:px-0">
          {[{ id: null, name: "Todos" }, ...categories].map((c) => (
            <Link
              key={c.id ?? "todos"}
              href={c.id ? `/produtos?categoria=${c.id}` : "/produtos"}
              aria-current={cat === c.id ? "page" : undefined}
              className={`flex h-9 shrink-0 items-center rounded-full px-4 text-[13px] ${
                cat === c.id ? "bg-brand font-bold text-ink" : "border border-line bg-card font-semibold text-muted"
              }`}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      {list.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} shopPhone={shop.phone} />
          ))}
        </div>
      ) : (
        <p className="card p-5 text-sm text-muted">Em breve, produtos por aqui.</p>
      )}
    </main>
  );
}
