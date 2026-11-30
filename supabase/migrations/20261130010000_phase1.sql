-- Fase 1: combo de servicos, avaliacoes, protecao contra faltas e lista de espera

-- ---------------------------------------------------------------
-- Combo de servicos: servicos extras no mesmo agendamento
-- ---------------------------------------------------------------
alter table public.appointments
  add column extra_service_ids uuid[] not null default '{}',
  add column services_label text;

-- Preenche fim, preco e nome dos servicos a partir do servico principal + extras
create or replace function private.fill_appointment_from_service()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ids uuid[];
  total_min int;
  total_price int;
  label text;
  n int;
begin
  -- extras sem repetir e sem o servico principal
  new.extra_service_ids := array(
    select e from unnest(coalesce(new.extra_service_ids, '{}')) e where e <> new.service_id group by e
  );
  ids := array[new.service_id] || new.extra_service_ids;

  select count(*), coalesce(sum(s.duration_minutes), 0), coalesce(sum(s.price_cents), 0)
    into n, total_min, total_price
    from public.services s where s.id = any(ids);
  if n = 0 or not exists (select 1 from public.services where id = new.service_id) then
    raise exception 'Servico inexistente';
  end if;

  select string_agg(s.name, ' + ' order by (s.id <> new.service_id), s.sort_order, s.name)
    into label
    from public.services s where s.id = any(ids);

  if tg_op = 'INSERT'
     or new.service_id is distinct from old.service_id
     or new.extra_service_ids is distinct from old.extra_service_ids
     or new.starts_at is distinct from old.starts_at then
    new.ends_at := new.starts_at + make_interval(mins => total_min);
    new.services_label := label;
  end if;
  if tg_op = 'INSERT' then
    new.price_cents := total_price;
  end if;
  return new;
end;
$$;

update public.appointments a set services_label = s.name from public.services s where s.id = a.service_id and a.services_label is null;

-- ---------------------------------------------------------------
-- Protecao contra faltas
-- ---------------------------------------------------------------
alter table public.shop_settings
  add column max_no_shows int not null default 2 check (max_no_shows between 0 and 20);
alter table public.profiles
  add column no_show_reset_at timestamptz;

create or replace function private.client_no_shows(p_client uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select count(*)::int
  from public.appointments a
  join public.profiles p on p.id = a.client_id
  where a.client_id = p_client
    and a.status = 'no_show'
    and (p.no_show_reset_at is null or a.starts_at > p.no_show_reset_at);
$$;

-- Situacao do cliente logado para agendar
create or replace function public.my_booking_status()
returns table (no_shows int, max_no_shows int, blocked boolean)
language sql stable security definer set search_path = ''
as $$
  select f.n, s.max_no_shows, s.max_no_shows > 0 and f.n >= s.max_no_shows
  from public.shop_settings s, (select private.client_no_shows(auth.uid()) as n) f
  limit 1;
$$;
revoke execute on function public.my_booking_status() from public, anon;
grant execute on function public.my_booking_status() to authenticated;

-- Faltas de todos os clientes (painel)
create or replace function public.client_no_show_counts()
returns table (client_id uuid, no_shows int)
language sql stable security definer set search_path = ''
as $$
  select a.client_id, count(*)::int
  from public.appointments a
  join public.profiles p on p.id = a.client_id
  where private.is_admin()
    and a.status = 'no_show'
    and (p.no_show_reset_at is null or a.starts_at > p.no_show_reset_at)
  group by a.client_id;
$$;
revoke execute on function public.client_no_show_counts() from public, anon;
grant execute on function public.client_no_show_counts() to authenticated;

create or replace function private.block_frequent_no_shows()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  lim int;
begin
  if new.client_id is null or new.client_id <> auth.uid() or private.is_admin() then
    return new;
  end if;
  select max_no_shows into lim from public.shop_settings limit 1;
  if lim > 0 and private.client_no_shows(new.client_id) >= lim then
    raise exception 'Cliente bloqueado por faltas' using errcode = 'P0001', hint = 'no_show_block';
  end if;
  return new;
end;
$$;
create trigger appointments_block_no_shows
  before insert on public.appointments
  for each row execute function private.block_frequent_no_shows();

-- ---------------------------------------------------------------
-- Novos tipos de notificacao
-- ---------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('reminder_day', 'reminder_2h', 'announcement', 'review', 'waitlist'));

-- Cancelamento so derruba lembretes, nao o pedido de avaliacao
create or replace function private.drop_stale_reminders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'scheduled' or new.starts_at <> old.starts_at then
    delete from public.notifications
    where appointment_id = new.id
      and kind in ('reminder_day', 'reminder_2h')
      and (push_sent_at is null or read_at is null);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------
-- Avaliacoes
-- ---------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  client_id uuid references public.profiles (id) on delete set null,
  client_name text not null default '',
  barber_id uuid not null references public.barbers (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text check (length(comment) <= 500),
  created_at timestamptz not null default now()
);
create index reviews_barber_id_idx on public.reviews (barber_id, created_at desc);
create index reviews_client_id_idx on public.reviews (client_id);

alter table public.reviews enable row level security;
create policy "avaliacoes leitura" on public.reviews for select to authenticated
  using (
    client_id = (select auth.uid())
    or barber_id = (select private.my_barber_id())
    or (select private.is_admin())
  );
create policy "avaliacoes admin apagar" on public.reviews for delete to authenticated
  using ((select private.is_admin()));

create or replace function public.submit_review(p_appointment uuid, p_rating int, p_comment text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a record;
begin
  select id, client_id, client_name, barber_id, status into a
    from public.appointments where id = p_appointment;
  if not found or a.client_id is distinct from auth.uid() or a.status <> 'completed' then
    raise exception 'Agendamento nao pode ser avaliado';
  end if;
  if p_rating not between 1 and 5 then
    raise exception 'Nota invalida';
  end if;
  insert into public.reviews (appointment_id, client_id, client_name, barber_id, rating, comment)
  values (a.id, a.client_id, a.client_name, a.barber_id, p_rating, nullif(left(trim(coalesce(p_comment, '')), 500), ''))
  on conflict (appointment_id) do update set rating = excluded.rating, comment = excluded.comment, created_at = now();
end;
$$;
revoke execute on function public.submit_review(uuid, int, text) from public, anon;
grant execute on function public.submit_review(uuid, int, text) to authenticated;

-- Media de cada barbeiro (publica, sem expor comentarios)
create or replace function public.barber_ratings()
returns table (barber_id uuid, average numeric, total int)
language sql stable security definer set search_path = ''
as $$
  select r.barber_id, round(avg(r.rating)::numeric, 1), count(*)::int
  from public.reviews r
  group by r.barber_id;
$$;
grant execute on function public.barber_ratings() to anon, authenticated;

-- Atendimento concluido: pede avaliacao ao cliente
create or replace function private.request_review()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' and new.client_id is not null then
    insert into public.notifications (user_id, kind, title, body, url, appointment_id)
    select new.client_id, 'review', 'Como foi seu atendimento?',
      'Dê uma nota para ' || coalesce(new.services_label, 'o serviço') || ' com ' || b.name || '. Leva 5 segundos.',
      '/meus-agendamentos?avaliar=' || new.id, new.id
    from public.barbers b where b.id = new.barber_id
    on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger appointments_request_review
  after update of status on public.appointments
  for each row execute function private.request_review();

-- ---------------------------------------------------------------
-- Lista de espera
-- ---------------------------------------------------------------
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  barber_id uuid references public.barbers (id) on delete cascade,
  service_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  unique nulls not distinct (client_id, day, barber_id)
);
create index waitlist_day_idx on public.waitlist (day) where notified_at is null;
create index waitlist_barber_id_idx on public.waitlist (barber_id);

alter table public.waitlist enable row level security;
create policy "espera leitura" on public.waitlist for select to authenticated
  using (client_id = (select auth.uid()) or (select private.is_admin()));
create policy "espera criar" on public.waitlist for insert to authenticated
  with check (client_id = (select auth.uid()) and day >= current_date);
create policy "espera apagar" on public.waitlist for delete to authenticated
  using (client_id = (select auth.uid()) or (select private.is_admin()));

-- Horario cancelado: avisa quem esta na lista de espera daquele dia
create or replace function private.notify_waitlist()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  tz text;
  d date;
  b_name text;
begin
  if not (old.status = 'scheduled' and new.status = 'cancelled' and new.starts_at > now()) then
    return new;
  end if;
  select timezone into tz from public.shop_settings limit 1;
  d := (new.starts_at at time zone tz)::date;
  select name into b_name from public.barbers where id = new.barber_id;

  with w as (
    update public.waitlist set notified_at = now()
    where day = d
      and notified_at is null
      and (barber_id is null or barber_id = new.barber_id)
      and client_id is distinct from new.client_id
    returning client_id, barber_id
  )
  insert into public.notifications (user_id, kind, title, body, url)
  select w.client_id, 'waitlist', 'Abriu um horário!',
    'Vagou ' || to_char(new.starts_at at time zone tz, 'DD/MM "às" HH24:MI') || ' com ' || b_name || '. Corre que é por ordem de chegada.',
    '/agendar?barbeiro=' || new.barber_id || '&data=' || to_char(d, 'YYYY-MM-DD')
  from w;
  return new;
end;
$$;
create trigger appointments_notify_waitlist
  after update of status on public.appointments
  for each row execute function private.notify_waitlist();

-- Lembretes usam o nome do combo
create or replace function public.enqueue_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shop_settings;
  n int := 0;
  k int;
begin
  select * into s from public.shop_settings limit 1;

  if s.remind_day_before then
    insert into public.notifications (user_id, kind, title, body, url, appointment_id)
    select a.client_id, 'reminder_day', 'Seu horário é amanhã',
      coalesce(a.services_label, sv.name) || ' com ' || b.name || ' às ' || to_char(a.starts_at at time zone s.timezone, 'HH24:MI') || '. Até lá!',
      '/meus-agendamentos', a.id
    from public.appointments a
    join public.services sv on sv.id = a.service_id
    join public.barbers b on b.id = a.barber_id
    where a.status = 'scheduled'
      and a.client_id is not null
      and a.starts_at <= now() + interval '24 hours'
      and a.starts_at > now() + interval '2 hours'
      and a.created_at <= a.starts_at - interval '24 hours'
    on conflict do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end if;

  if s.remind_2h then
    insert into public.notifications (user_id, kind, title, body, url, appointment_id)
    select a.client_id, 'reminder_2h', 'Seu horário é daqui a pouco',
      coalesce(a.services_label, sv.name) || ' com ' || b.name || ' hoje às ' || to_char(a.starts_at at time zone s.timezone, 'HH24:MI') || '.',
      '/meus-agendamentos', a.id
    from public.appointments a
    join public.services sv on sv.id = a.service_id
    join public.barbers b on b.id = a.barber_id
    where a.status = 'scheduled'
      and a.client_id is not null
      and a.starts_at <= now() + interval '2 hours'
      and a.starts_at > now() + interval '15 minutes'
      and a.created_at <= a.starts_at - interval '2 hours'
    on conflict do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end if;

  return n;
end;
$$;

-- Cadastro com Google: o nome vem em 'full_name' ou 'name'
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.raw_user_meta_data ->> 'phone'
  );
  return new;
end;
$$;
