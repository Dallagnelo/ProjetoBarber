import Link from "next/link";
import { Suspense } from "react";
import { Modal } from "@/components/modal";
import { ImageIcon, PlusIcon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Alert } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { productImageUrl } from "@/lib/products";
import { deleteProduct, saveProduct } from "../actions";
import { ImageInput } from "./image-input";

export default function ProdutosAdminPage({ searchParams }: PageProps<"/admin/produtos">) {
  return (
    <Suspense fallback={<main className="px-4 py-6 text-muted lg:px-8">Carregando...</main>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/admin/produtos">, "searchParams">) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const { supabase } = await requireAdmin();
  const { data: products } = await supabase
    .from("products")
    .select("*")
    .order("sort_order")
    .order("name");

  const editId = one("editar");
  const isNew = one("novo") === "1";
  const editing = products?.find((p) => p.id === editId) ?? null;
  const modalOpen = isNew || !!editing;
  const err = one("erro");
  const ok = one("ok");
  const categories = [...new Set((products ?? []).map((p) => p.category).filter((c): c is string => !!c))].sort();

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-8 lg:pt-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="eyebrow text-brand">VITRINE DO APP</span>
          <h1 className="font-display m-0 text-5xl leading-none">PRODUTOS</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/produtos" className="btn-ghost">
            Ver vitrine
          </Link>
          <Link href="/admin/produtos?novo=1" scroll={false} className="btn-primary-sm">
            <PlusIcon size={18} />
            Novo produto
          </Link>
        </div>
      </header>

      {err && !modalOpen && <Alert kind="error">{err}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}

      {!products?.length ? (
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
                  <span className="truncate text-xs text-muted">{p.category ?? "Sem categoria"}</span>
                  <span className="text-sm font-bold text-brand">{formatPrice(p.price_cents)}</span>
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

      {modalOpen && (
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
            <Field label="Nome">
              <input name="name" defaultValue={editing?.name} required maxLength={120} className="field" />
            </Field>
            <Field label="Descrição curta">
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
                <input
                  name="category"
                  list="categorias"
                  defaultValue={editing?.category ?? ""}
                  placeholder="Cabelo, Barba..."
                  maxLength={60}
                  className="field"
                />
                <datalist id="categorias">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
            </div>
            <Field label="Ordem na vitrine">
              <input name="sort_order" type="number" defaultValue={editing?.sort_order ?? 0} className="field" />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="in_stock"
                defaultChecked={editing?.in_stock ?? true}
                className="h-4 w-4 accent-[#FFC700]"
              />
              Tem em estoque
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="active"
                defaultChecked={editing?.active ?? true}
                className="h-4 w-4 accent-[#FFC700]"
              />
              Mostrar na vitrine
            </label>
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
