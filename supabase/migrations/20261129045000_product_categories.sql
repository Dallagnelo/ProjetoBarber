-- Categorias de produtos criadas pelo admin, com opcao de ocultar da vitrine
create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  visible boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create unique index product_categories_name_key on public.product_categories (lower(name));

alter table public.products
  add column category_id uuid references public.product_categories (id) on delete set null;
create index products_category_id_idx on public.products (category_id);

-- Converte as categorias digitadas antes em categorias de verdade
insert into public.product_categories (name)
select distinct on (lower(trim(category))) trim(category)
from public.products
where nullif(trim(category), '') is not null
on conflict do nothing;

update public.products p
set category_id = c.id
from public.product_categories c
where lower(trim(p.category)) = lower(c.name);

comment on column public.products.category is 'Obsoleto: use category_id';

alter table public.product_categories enable row level security;

create policy "categorias leitura" on public.product_categories for select to anon, authenticated
  using (visible or (select private.is_admin()));
create policy "categorias admin inserir" on public.product_categories for insert to authenticated
  with check ((select private.is_admin()));
create policy "categorias admin alterar" on public.product_categories for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "categorias admin excluir" on public.product_categories for delete to authenticated
  using ((select private.is_admin()));

-- Produto de categoria oculta tambem some da vitrine
alter policy "produtos leitura" on public.products
  using (
    (select private.is_admin())
    or (
      active
      and (
        category_id is null
        or exists (select 1 from public.product_categories c where c.id = category_id and c.visible)
      )
    )
  );
