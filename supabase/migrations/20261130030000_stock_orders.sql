-- Controle de estoque e pedidos de produtos
-- Fluxo: entrada no estoque > produto na vitrine > cliente vem comprar > pedido (reserva e baixa o estoque)
-- > retirada. Cancelar um pedido devolve as unidades ao estoque.

-- ---------------- Estoque no produto ----------------
alter table public.products
  add column stock_qty int not null default 0 check (stock_qty >= 0),
  add column track_stock boolean not null default false;

comment on column public.products.stock_qty is 'Unidades disponiveis (so muda por public.stock_move / pedidos)';
comment on column public.products.track_stock is 'true = esgotado/disponivel e calculado pela quantidade em estoque';

-- Com controle de estoque ligado, "em estoque" segue a quantidade
create or replace function private.sync_product_in_stock()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.track_stock then
    new.in_stock := new.stock_qty > 0;
  end if;
  return new;
end;
$$;

create trigger products_sync_in_stock
before insert or update of stock_qty, track_stock, in_stock on public.products
for each row execute function private.sync_product_in_stock();

-- ---------------- Pedidos ----------------
create type public.order_status as enum ('reservado', 'retirado', 'cancelado');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number int generated always as identity,
  client_id uuid references public.profiles (id) on delete set null,
  customer_name text not null check (length(customer_name) between 1 and 120),
  customer_phone text check (length(customer_phone) <= 30),
  note text check (length(note) <= 300),
  status public.order_status not null default 'reservado',
  total_cents int not null default 0 check (total_cents >= 0),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  picked_up_at timestamptz,
  cancelled_at timestamptz
);
create unique index orders_number_key on public.orders (number);
create index orders_status_created_idx on public.orders (status, created_at desc);
create index orders_client_id_idx on public.orders (client_id);
create index orders_created_by_idx on public.orders (created_by);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  unit_price_cents int not null check (unit_price_cents >= 0),
  qty int not null check (qty between 1 and 999)
);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_id_idx on public.order_items (product_id);

-- ---------------- Historico do estoque ----------------
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  kind text not null check (kind in ('entrada', 'pedido', 'cancelamento', 'ajuste', 'perda')),
  qty int not null,
  balance int not null check (balance >= 0),
  note text check (length(note) <= 200),
  order_id uuid references public.orders (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index stock_movements_product_created_idx on public.stock_movements (product_id, created_at desc);
create index stock_movements_created_idx on public.stock_movements (created_at desc);
create index stock_movements_order_id_idx on public.stock_movements (order_id);
create index stock_movements_created_by_idx on public.stock_movements (created_by);

-- So o admin le; toda escrita passa pelas funcoes abaixo (mantem estoque e historico juntos)
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.stock_movements enable row level security;

create policy "pedidos admin leitura" on public.orders for select to authenticated
  using ((select private.is_admin()));
create policy "itens pedido admin leitura" on public.order_items for select to authenticated
  using ((select private.is_admin()));
create policy "estoque admin leitura" on public.stock_movements for select to authenticated
  using ((select private.is_admin()));

-- ---------------- Funcoes ----------------

-- Mexe no estoque de um produto e registra no historico.
-- entrada: soma p_qty | perda: tira p_qty | ajuste: p_qty vira a contagem real
create or replace function public.stock_move(p_product uuid, p_kind text, p_qty int, p_note text default null)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  cur int;
  delta int;
begin
  if not private.is_admin() then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_kind not in ('entrada', 'perda', 'ajuste') then
    raise exception 'tipo invalido' using errcode = '22023';
  end if;
  if p_qty is null or p_qty < 0 or p_qty > 100000 or (p_kind <> 'ajuste' and p_qty = 0) then
    raise exception 'quantidade invalida' using errcode = '22023';
  end if;

  select stock_qty into cur from public.products where id = p_product for update;
  if not found then
    raise exception 'produto nao encontrado' using errcode = 'P0002';
  end if;

  delta := case p_kind when 'entrada' then p_qty when 'perda' then -p_qty else p_qty - cur end;
  if cur + delta < 0 then
    raise exception 'estoque insuficiente' using errcode = '23514';
  end if;

  update public.products set stock_qty = cur + delta, track_stock = true where id = p_product;
  if delta <> 0 or p_kind = 'ajuste' then
    insert into public.stock_movements (product_id, kind, qty, balance, note)
    values (p_product, p_kind, delta, cur + delta, nullif(left(trim(p_note), 200), ''));
  end if;
  return cur + delta;
end;
$$;
revoke execute on function public.stock_move(uuid, text, int, text) from public, anon;
grant execute on function public.stock_move(uuid, text, int, text) to authenticated;

-- Registra um pedido e ja tira os produtos do estoque (ficam reservados para o cliente).
-- p_items: [{"product_id": "...", "qty": 2}, ...]
create or replace function public.create_order(
  p_customer_name text,
  p_items jsonb,
  p_client uuid default null,
  p_customer_phone text default null,
  p_note text default null,
  p_picked_up boolean default false
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  oid uuid;
  it record;
  prod record;
  total int := 0;
  n int := 0;
begin
  if not private.is_admin() then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if nullif(trim(p_customer_name), '') is null then
    raise exception 'informe o cliente' using errcode = '22023';
  end if;

  insert into public.orders (client_id, customer_name, customer_phone, note, status, picked_up_at)
  values (
    p_client,
    left(trim(p_customer_name), 120),
    nullif(left(trim(p_customer_phone), 30), ''),
    nullif(left(trim(p_note), 300), ''),
    case when p_picked_up then 'retirado' else 'reservado' end::public.order_status,
    case when p_picked_up then now() end
  )
  returning id into oid;

  -- soma itens repetidos e trava os produtos sempre na mesma ordem
  for it in
    select (e ->> 'product_id')::uuid as product_id, sum((e ->> 'qty')::int)::int as qty
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e
    where coalesce((e ->> 'qty')::int, 0) > 0
    group by 1
    order by 1
  loop
    select id, name, price_cents, stock_qty, track_stock into prod
    from public.products where id = it.product_id for update;
    if not found then
      raise exception 'produto nao encontrado' using errcode = 'P0002';
    end if;
    if it.qty > 999 then
      raise exception 'quantidade invalida' using errcode = '22023';
    end if;
    if prod.track_stock then
      if prod.stock_qty < it.qty then
        raise exception 'estoque insuficiente: %', prod.name using errcode = '23514';
      end if;
      update public.products set stock_qty = stock_qty - it.qty where id = prod.id;
      insert into public.stock_movements (product_id, kind, qty, balance, order_id)
      values (prod.id, 'pedido', -it.qty, prod.stock_qty - it.qty, oid);
    end if;
    insert into public.order_items (order_id, product_id, product_name, unit_price_cents, qty)
    values (oid, prod.id, prod.name, prod.price_cents, it.qty);
    total := total + prod.price_cents * it.qty;
    n := n + 1;
  end loop;

  if n = 0 then
    raise exception 'pedido sem produtos' using errcode = '22023';
  end if;
  update public.orders set total_cents = total where id = oid;
  return oid;
end;
$$;
revoke execute on function public.create_order(text, jsonb, uuid, text, text, boolean) from public, anon;
grant execute on function public.create_order(text, jsonb, uuid, text, text, boolean) to authenticated;

-- Muda a situacao do pedido. Cancelar devolve as unidades ao estoque.
create or replace function public.set_order_status(p_order uuid, p_status public.order_status)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  cur public.order_status;
  it record;
  bal int;
begin
  if not private.is_admin() then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  select status into cur from public.orders where id = p_order for update;
  if not found then
    raise exception 'pedido nao encontrado' using errcode = 'P0002';
  end if;
  if cur = p_status then
    return;
  end if;
  if cur = 'cancelado' then
    raise exception 'pedido ja cancelado' using errcode = '22023';
  end if;

  if p_status = 'retirado' then
    update public.orders set status = 'retirado', picked_up_at = now() where id = p_order;
  elsif p_status = 'reservado' then
    update public.orders set status = 'reservado', picked_up_at = null where id = p_order;
  else
    -- devolve so o que saiu do estoque por este pedido
    for it in
      select m.product_id, -sum(m.qty)::int as qty
      from public.stock_movements m
      where m.order_id = p_order and m.kind = 'pedido'
      group by m.product_id
      order by m.product_id
    loop
      update public.products set stock_qty = stock_qty + it.qty where id = it.product_id
      returning stock_qty into bal;
      if found then
        insert into public.stock_movements (product_id, kind, qty, balance, order_id)
        values (it.product_id, 'cancelamento', it.qty, bal, p_order);
      end if;
    end loop;
    update public.orders set status = 'cancelado', cancelled_at = now() where id = p_order;
  end if;
end;
$$;
revoke execute on function public.set_order_status(uuid, public.order_status) from public, anon;
grant execute on function public.set_order_status(uuid, public.order_status) to authenticated;
