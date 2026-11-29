-- Vitrine de produtos (pomadas, shampoos, etc.) com fotos no Storage
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  description text check (length(description) <= 600),
  category text check (length(category) <= 60),
  price_cents int not null check (price_cents >= 0),
  image_path text,
  in_stock boolean not null default true,
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index products_active_sort_idx on public.products (active, sort_order, name);

alter table public.products enable row level security;

create policy "produtos leitura" on public.products for select to anon, authenticated
  using (active or (select private.is_admin()));
create policy "produtos admin inserir" on public.products for insert to authenticated
  with check ((select private.is_admin()));
create policy "produtos admin alterar" on public.products for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "produtos admin excluir" on public.products for delete to authenticated
  using ((select private.is_admin()));

-- Bucket publico de fotos (so leitura publica; escrita so admin)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "fotos produtos admin inserir" on storage.objects for insert to authenticated
  with check (bucket_id = 'products' and (select private.is_admin()));
create policy "fotos produtos admin alterar" on storage.objects for update to authenticated
  using (bucket_id = 'products' and (select private.is_admin()));
create policy "fotos produtos admin excluir" on storage.objects for delete to authenticated
  using (bucket_id = 'products' and (select private.is_admin()));
