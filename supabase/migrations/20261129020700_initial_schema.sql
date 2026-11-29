-- AppBarber: esquema inicial (passo 1 do plano)
-- Papeis: cliente (padrao), barbeiro, admin.

create extension if not exists btree_gist with schema extensions;

create schema if not exists private;

-- ---------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------
create type public.user_role as enum ('client', 'barber', 'admin');
create type public.appointment_status as enum ('scheduled', 'completed', 'cancelled', 'no_show');

-- ---------------------------------------------------------------
-- Configuracoes da barbearia (linha unica)
-- ---------------------------------------------------------------
create table public.shop_settings (
  id boolean primary key default true check (id),
  name text not null default 'Minha Barbearia',
  phone text,
  address text,
  timezone text not null default 'America/Sao_Paulo',
  slot_interval_minutes int not null default 15 check (slot_interval_minutes between 5 and 120),
  min_cancel_hours int not null default 2 check (min_cancel_hours >= 0),
  max_days_ahead int not null default 30 check (max_days_ahead > 0),
  updated_at timestamptz not null default now()
);
insert into public.shop_settings default values;

-- ---------------------------------------------------------------
-- Perfis (1:1 com auth.users)
-- ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  role public.user_role not null default 'client',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Barbeiros
-- ---------------------------------------------------------------
create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  name text not null,
  photo_url text,
  bio text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Servicos
-- ---------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  duration_minutes int not null check (duration_minutes between 5 and 480),
  price_cents int not null check (price_cents >= 0),
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.barber_services (
  barber_id uuid not null references public.barbers (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  primary key (barber_id, service_id)
);
create index barber_services_service_id_idx on public.barber_services (service_id);

-- ---------------------------------------------------------------
-- Horario de trabalho semanal por barbeiro (0 = domingo)
-- ---------------------------------------------------------------
create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references public.barbers (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);
create index working_hours_barber_weekday_idx on public.working_hours (barber_id, weekday);

-- Folgas, ferias, bloqueios pontuais
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references public.barbers (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  check (ends_at > starts_at)
);
create index time_off_barber_range_idx on public.time_off using gist (barber_id, tstzrange(starts_at, ends_at));

-- ---------------------------------------------------------------
-- Agendamentos
-- ---------------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.profiles (id) on delete set null,
  client_name text not null,
  client_phone text,
  barber_id uuid not null references public.barbers (id) on delete restrict,
  service_id uuid not null references public.services (id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  price_cents int not null check (price_cents >= 0),
  status public.appointment_status not null default 'scheduled',
  notes text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- impede dois agendamentos ativos sobrepostos para o mesmo barbeiro
  constraint appointments_no_overlap exclude using gist (
    barber_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('scheduled', 'completed'))
);
create index appointments_client_id_idx on public.appointments (client_id);
create index appointments_service_id_idx on public.appointments (service_id);
create index appointments_starts_at_idx on public.appointments (starts_at);

-- ---------------------------------------------------------------
-- Funcoes auxiliares (schema privado, fora da API)
-- ---------------------------------------------------------------
create or replace function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function private.my_barber_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.barbers where profile_id = (select auth.uid());
$$;

grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.my_barber_id() to authenticated;

-- Cria perfil automaticamente no cadastro
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'phone'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Cliente nao pode se promover a admin
create or replace function private.protect_profile_role()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role and not private.is_admin() then
    raise exception 'Somente admin pode alterar o papel do usuario';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function private.protect_profile_role();

-- Preenche fim e preco a partir do servico
create or replace function private.fill_appointment_from_service()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  s record;
begin
  select duration_minutes, price_cents into s from public.services where id = new.service_id;
  if not found then
    raise exception 'Servico inexistente';
  end if;
  if tg_op = 'INSERT' or new.service_id is distinct from old.service_id or new.starts_at is distinct from old.starts_at then
    new.ends_at := new.starts_at + make_interval(mins => s.duration_minutes);
  end if;
  if tg_op = 'INSERT' then
    new.price_cents := s.price_cents;
  end if;
  return new;
end;
$$;

create trigger appointments_fill_from_service
  before insert or update on public.appointments
  for each row execute function private.fill_appointment_from_service();

-- ---------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------
alter table public.shop_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.barbers enable row level security;
alter table public.services enable row level security;
alter table public.barber_services enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.appointments enable row level security;

-- Dados publicos do catalogo: leitura para todos, escrita so admin
create policy "catalogo leitura" on public.shop_settings for select to anon, authenticated using (true);
create policy "catalogo admin" on public.shop_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "barbeiros leitura" on public.barbers for select to anon, authenticated using (active or (select private.is_admin()));
create policy "barbeiros admin" on public.barbers for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "servicos leitura" on public.services for select to anon, authenticated using (active or (select private.is_admin()));
create policy "servicos admin" on public.services for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "barber_services leitura" on public.barber_services for select to anon, authenticated using (true);
create policy "barber_services admin" on public.barber_services for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "horarios leitura" on public.working_hours for select to anon, authenticated using (true);
create policy "horarios admin" on public.working_hours for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Folgas: leitura publica (necessaria para calcular horarios livres), escrita admin ou o proprio barbeiro
create policy "folgas leitura" on public.time_off for select to anon, authenticated using (true);
create policy "folgas escrita" on public.time_off for all to authenticated
  using ((select private.is_admin()) or barber_id = (select private.my_barber_id()))
  with check ((select private.is_admin()) or barber_id = (select private.my_barber_id()));

-- Perfis
create policy "perfil proprio leitura" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy "perfil proprio edicao" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

-- Agendamentos
create policy "agendamentos leitura" on public.appointments for select to authenticated
  using (
    client_id = (select auth.uid())
    or barber_id = (select private.my_barber_id())
    or (select private.is_admin())
  );
create policy "agendamentos criar" on public.appointments for insert to authenticated
  with check (
    (client_id = (select auth.uid()) and status = 'scheduled' and starts_at > now())
    or (select private.is_admin())
  );
-- Cliente nao edita direto: cancela pela funcao cancel_my_appointment
create policy "agendamentos alterar" on public.appointments for update to authenticated
  using (barber_id = (select private.my_barber_id()) or (select private.is_admin()))
  with check (barber_id = (select private.my_barber_id()) or (select private.is_admin()));

create or replace function public.cancel_my_appointment(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  min_hours int;
begin
  select min_cancel_hours into min_hours from public.shop_settings;
  update public.appointments
     set status = 'cancelled'
   where id = p_id
     and client_id = (select auth.uid())
     and status = 'scheduled'
     and starts_at > now() + make_interval(hours => min_hours);
  if not found then
    raise exception 'Agendamento nao pode ser cancelado';
  end if;
end;
$$;
revoke execute on function public.cancel_my_appointment(uuid) from public, anon;
grant execute on function public.cancel_my_appointment(uuid) to authenticated;

-- ---------------------------------------------------------------
-- Horarios ocupados (para o cliente ver disponibilidade sem expor dados de outros clientes)
-- ---------------------------------------------------------------
create or replace function public.busy_slots(p_barber_id uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select a.starts_at, a.ends_at
  from public.appointments a
  where a.barber_id = p_barber_id
    and a.status in ('scheduled', 'completed')
    and tstzrange(a.starts_at, a.ends_at) && tstzrange(p_from, p_to)
  union all
  select t.starts_at, t.ends_at
  from public.time_off t
  where t.barber_id = p_barber_id
    and tstzrange(t.starts_at, t.ends_at) && tstzrange(p_from, p_to);
$$;
grant execute on function public.busy_slots(uuid, timestamptz, timestamptz) to anon, authenticated;
