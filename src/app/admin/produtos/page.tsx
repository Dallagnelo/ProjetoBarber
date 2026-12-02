import Link from "next/link";
import { SectionTabs } from "../section-tabs";
import { Suspense } from "react";
import { Modal } from "@/components/modal";
import { ImageIcon, PlusIcon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Alert } from "@/components/ui";
import { getShop, requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { productImageUrl } from "@/lib/products";
import { deleteCategory, deleteProduct, saveCategory, saveProduct } from "../actions";
import { GalleryInput } from "./gallery-input";
import { ImageInput } from "./image-input";
import { PageSkeleton } from "@/components/skeleton";

export default function ProdutosAdminPage({ searchParams }: PageProps<"/admin/produtos">) {
  return (
    <Suspense fallback={<PageSkeleton variant="admin" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/admin/produtos">, "searchParams">) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const [{ supabase }, shop] = await Promise.all([requireAdmin(), getShop()]);
  const notifyDefault = shop.notify_new_products;
  const [{ data: products }, { data: cats }] = await Promise.all([
    supabase.from("products").select("*").order("sort_order").order("name"),
    supabase.from("product_categories").select("*").order("sort_order").order("name"),
  ]);
  const categories = cats ?? [];
  const tab = one("aba") === "categorias" ? "categorias" : "produtos";
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null;

  const editId = one("editar");
  const isNew = one("novo") === "1";
  const editing = tab === "produtos" ? (products?.find((p) => p.id === editId) ?? null) : null;
  const editingCat = tab === "categorias" ? (categories.find((c) => c.id === editId) ?? null) : null;
  const modalOpen = isNew || !!editing || !!editingCat;
  const err = one("erro");
  const ok = one("ok");

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <SectionTabs group="produtos" current="/admin/produtos" />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-display m-0 text-5xl leading-none">PRODUTOS</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/produtos" className="btn-ghost">
            Ver vitrine
          </Link>
          <Link
            href={tab === "categorias" ? "/admin/produtos?aba=categorias&novo=1" : "/admin/produtos?novo=1"}
            scroll={false}
            className="btn-primary-sm"
          >
            <PlusIcon size={18} />
            {tab === "categorias" ? "Nova categoria" : "Novo produto"}
          </Link>
        </div>
      </header>

      <div role="tablist" className="flex gap-1 self-start rounded-xl bg-card p-1">
        {(
          [
            ["produtos", "Produtos", "/admin/produtos"],
            ["categorias", "Categorias", "/admin/produtos?aba=categorias"],
          ] as const
        ).map(([key, label, href]) => (
          <Link
            key={key}
            role="tab"
            aria-selected={tab === key}
            href={href}
            className={`flex h-9 items-center rounded-[9px] px-3.5 text-[13px] ${
              tab === key ? "bg-brand font-bold text-ink" : "font-semibold text-muted"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {err && !modalOpen && <Alert kind="error">{err}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}

      {tab === "categorias" ? (
        <CategoriesTab
          categories={categories}
          products={products ?? []}
          editing={editingCat}
          isNew={isNew}
          error={err}
        />
      ) : !products?.length ? (
        <section className="card flex flex-col items-start gap-3 rounded-[20px] p-6">
          <b className="text-lg">Sua vitrine está vazia</b>
          <p className="text-sm text-muted">
            Cadastre pomadas, óleos, shampoos e o que mais vender na barbearia. Os clientes veem na aba Produtos do
            app e pedem pelo WhatsApp.
          </p>
          <Link href="/admin/produtos?novo=1" scroll={false} className="btn-primary-sm">
            <PlusIcon size={18} />
            Cadastrar primeiro produto
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((p) => {
            const img = productImageUrl(p.image_path);
            return (
              <Link
                key={p.id}
                href={`/admin/produtos?editar=${p.id}`}
                scroll={false}
                className="card flex items-center gap-3.5 p-3 hover:border-line-2"
              >
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ink-2 text-line-2">
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon size={24} />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="truncate text-[15px]">{p.name}</b>
                  <span className="truncate text-xs text-muted">
                    {catName(p.category_id) ?? "Sem categoria"}
                    {p.category_id && !categories.find((c) => c.id === p.category_id)?.visible && " (oculta)"}
                  </span>
                  <span className="text-sm font-bold text-brand">
                    {formatPrice(p.price_cents)}
                    {p.track_stock && (
                      <span className="ml-2 text-xs font-semibold text-muted">
                        {p.stock_qty === 1 ? "1 un." : `${p.stock_qty} un.`}
                      </span>
                    )}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  {!p.active ? (
                    <span className="rounded-full bg-line px-2 py-0.5 text-[11px] font-semibold text-muted">Oculto</span>
                  ) : !p.in_stock ? (
                    <span className="rounded-full bg-bad-tint px-2 py-0.5 text-[11px] font-semibold text-bad">
                      Esgotado
                    </span>
                  ) : (
                    <span className="rounded-full bg-ok-tint px-2 py-0.5 text-[11px] font-semibold text-ok">
                      À venda
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {tab === "produtos" && modalOpen && (
        <Modal
          title={editing ? "EDITAR PRODUTO" : "NOVO PRODUTO"}
          eyebrow="VITRINE"
          closeHref="/admin/produtos"
          error={err}
        >
          <form action={saveProduct} className="flex flex-col gap-3">
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <ImageInput current={productImageUrl(editing?.image_path)} />
            {editing?.image_path && (
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" name="remove_image" className="h-4 w-4 accent-[#FFC700]" />
                Remover foto atual
              </label>
            )}
            <GalleryInput
              key={editing?.id ?? "novo"}
              current={(editing?.gallery_paths ?? []).map((path) => ({ path, url: productImageUrl(path)! }))}
            />
            <Field label="Nome">
              <input name="name" defaultValue={editing?.name} required maxLength={120} className="field" />
            </Field>
            <Field label="Descrição">
              <textarea
                name="description"
                defaultValue={editing?.description ?? ""}
                maxLength={600}
                rows={2}
                placeholder="Pomada efeito matte, fixação forte. 120 g."
                className="field resize-none"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Preço (R$)">
                <input
                  name="price"
                  inputMode="decimal"
                  defaultValue={editing ? (editing.price_cents / 100).toFixed(2).replace(".", ",") : ""}
                  placeholder="39,90"
                  required
                  className="field"
                />
              </Field>
              <Field label="Categoria">
                <select name="category_id" defaultValue={editing?.category_id ?? ""} className="field">
                  <option value="">Sem categoria</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.visible ? "" : " (oculta)"}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Ordem na vitrine">
              <input name="sort_order" type="number" defaultValue={editing?.sort_order ?? 0} className="field" />
            </Field>
            {!editing ? (
              <Field label="Quantidade em estoque">
                <input
                  name="initial_stock"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100000}
                  placeholder="0"
                  className="field"
                />
              </Field>
            ) : editing.track_stock ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3">
                <span className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-semibold text-muted">Estoque</span>
                  <b className="text-[15px]">
                    {editing.stock_qty === 0
                      ? "Esgotado"
                      : editing.stock_qty === 1
                        ? "1 unidade"
                        : `${editing.stock_qty} unidades`}
                  </b>
                </span>
                <Link
                  href={`/admin/estoque?mover=${editing.id}&tipo=entrada`}
                  className="text-[13px] font-semibold text-brand"
                >
                  Dar entrada
                </Link>
              </div>
            ) : (
              <>
                <input type="hidden" name="in_stock_field" value="1" />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="in_stock"
                    defaultChecked={editing.in_stock}
                    className="h-4 w-4 accent-[#FFC700]"
                  />
                  Tem em estoque
                </label>
                <p className="-mt-1 text-xs text-muted">
                  Para o sistema controlar sozinho,{" "}
                  <Link href={`/admin/estoque?mover=${editing.id}&tipo=ajuste`} className="font-semibold text-brand">
                    informe quantas unidades tem
                  </Link>
                  .
                </p>
              </>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="active"
                defaultChecked={editing?.active ?? true}
                className="h-4 w-4 accent-[#FFC700]"
              />
              Mostrar na vitrine
            </label>
            {!editing && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="notify"
                  defaultChecked={notifyDefault}
                  className="h-4 w-4 accent-[#FFC700]"
                />
                Avisar os clientes sobre este produto
              </label>
            )}
            <SubmitButton className="btn-primary-sm mt-1" pendingText="Salvando...">
              Salvar produto
            </SubmitButton>
          </form>
          {editing && (
            <form action={deleteProduct} className="flex">
              <input type="hidden" name="id" value={editing.id} />
              <SubmitButton
                className="btn-ghost w-full text-bad"
                pendingText="Excluindo..."
                confirm={`Excluir ${editing.name}? Isso não pode ser desfeito.`}
              >
                Excluir produto
              </SubmitButton>
            </form>
          )}
        </Modal>
      )}
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

type Category = { id: string; name: string; visible: boolean; sort_order: number };
type ProductLite = { id: string; name: string; category_id: string | null; image_path: string | null };

function CategoriesTab({
  categories,
  products,
  editing,
  isNew,
  error,
}: {
  categories: Category[];
  products: ProductLite[];
  editing: Category | null;
  isNew: boolean;
  error?: string;
}) {
  const count = (id: string) => products.filter((p) => p.category_id === id).length;
  return (
    <>
      {!categories.length ? (
        <section className="card flex flex-col items-start gap-3 rounded-[20px] p-6">
          <b className="text-lg">Nenhuma categoria ainda</b>
          <p className="text-sm text-muted">
            Crie categorias como Cabelo, Barba ou Kits. Você escolhe quais aparecem na vitrine e quais produtos ficam
            em cada uma.
          </p>
          <Link href="/admin/produtos?aba=categorias&novo=1" scroll={false} className="btn-primary-sm">
            <PlusIcon size={18} />
            Criar primeira categoria
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/admin/produtos?aba=categorias&editar=${c.id}`}
              scroll={false}
              className="card flex items-center gap-3.5 p-4 hover:border-line-2"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="truncate text-[15px]">{c.name}</b>
                <span className="text-xs text-muted">
                  {count(c.id) === 1 ? "1 produto" : `${count(c.id)} produtos`}
                </span>
              </span>
              {c.visible ? (
                <span className="rounded-full bg-ok-tint px-2 py-0.5 text-[11px] font-semibold text-ok">Na vitrine</span>
              ) : (
                <span className="rounded-full bg-line px-2 py-0.5 text-[11px] font-semibold text-muted">Oculta</span>
              )}
            </Link>
          ))}
        </div>
      )}

      {(isNew || editing) && (
        <Modal
          title={editing ? "EDITAR CATEGORIA" : "NOVA CATEGORIA"}
          eyebrow="VITRINE"
          closeHref="/admin/produtos?aba=categorias"
          error={error}
        >
          <form action={saveCategory} className="flex flex-col gap-3">
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <Field label="Nome">
              <input
                name="name"
                defaultValue={editing?.name}
                required
                maxLength={60}
                placeholder="Cabelo, Barba, Kits..."
                className="field"
              />
            </Field>
            <Field label="Ordem na vitrine">
              <input name="sort_order" type="number" defaultValue={editing?.sort_order ?? 0} className="field" />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="visible"
                defaultChecked={editing?.visible ?? true}
                className="h-4 w-4 accent-[#FFC700]"
              />
              Mostrar na vitrine
            </label>
            <p className="-mt-1 text-xs text-muted">Com a categoria oculta, os produtos dela também saem da vitrine.</p>
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1.5 text-[13px] font-semibold text-muted">Produtos desta categoria</legend>
              {!products.length && <p className="text-sm text-muted">Nenhum produto cadastrado ainda.</p>}
              <div className="flex max-h-64 flex-col overflow-y-auto rounded-xl border border-line">
                {products.map((p) => {
                  const other = p.category_id && p.category_id !== editing?.id
                    ? categories.find((c) => c.id === p.category_id)?.name
                    : null;
                  return (
                    <label
                      key={p.id}
                      className="flex items-center gap-3 border-b border-line px-3 py-2.5 text-sm last:border-0 hover:bg-card"
                    >
                      <input
                        type="checkbox"
                        name="products"
                        value={p.id}
                        defaultChecked={!!editing && p.category_id === editing.id}
                        className="h-4 w-4 accent-[#FFC700]"
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-semibold">{p.name}</span>
                        {other && <span className="text-xs text-muted">Hoje em: {other} (será movido)</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <SubmitButton className="btn-primary-sm mt-1" pendingText="Salvando...">
              Salvar categoria
            </SubmitButton>
          </form>
          {editing && (
            <form action={deleteCategory} className="flex">
              <input type="hidden" name="id" value={editing.id} />
              <SubmitButton
                className="btn-ghost w-full text-bad"
                pendingText="Excluindo..."
                confirm={`Excluir a categoria ${editing.name}? Os produtos dela continuam cadastrados, sem categoria.`}
              >
                Excluir categoria
              </SubmitButton>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
