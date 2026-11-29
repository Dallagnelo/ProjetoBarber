-- Notificacoes: aparelhos inscritos (web push), caixa de avisos por usuario,
-- avisos enviados pelo admin e lembretes automaticos de horario.

-- Regras ligadas/desligadas pelo admin
alter table public.shop_settings
  add column remind_day_before boolean not null default true,
  add column remind_2h boolean not null default true,
  add column notify_new_products boolean not null default true;

-- ---------------------------------------------------------------
-- Aparelhos com notificacao ativada
-- ---------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "aparelhos leitura" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "aparelhos excluir" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- grava o aparelho do usuario logado (o mesmo aparelho pode trocar de conta)
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then
    raise exception 'invalid endpoint';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;
revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------
-- Avisos enviados pelo admin (manuais ou de produto novo)
-- ---------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'manual' check (kind in ('manual', 'product')),
  title text not null check (length(title) between 1 and 80),
  body text not null check (length(body) between 1 and 300),
  url text check (url ~ '^/'),
  product_id uuid references public.products (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  recipients int not null default 0,
  created_at timestamptz not null default now()
);
create index announcements_created_at_idx on public.announcements (created_at desc);
create index announcements_product_id_idx on public.announcements (product_id);
create index announcements_created_by_idx on public.announcements (created_by);

alter table public.announcements enable row level security;
create policy "avisos admin leitura" on public.announcements for select to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------
-- Caixa de notificacoes de cada usuario
-- ---------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('reminder_day', 'reminder_2h', 'announcement')),
  title text not null,
  body text not null,
  url text,
  appointment_id uuid references public.appointments (id) on delete cascade,
  announcement_id uuid references public.announcements (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  push_sent_at timestamptz,
  push_status text
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_pending_idx on public.notifications (created_at) where push_sent_at is null;
create index notifications_announcement_id_idx on public.notifications (announcement_id);
create unique index notifications_appointment_kind_key on public.notifications (appointment_id, kind)
  where appointment_id is not null;

alter table public.notifications enable row level security;
create policy "notificacoes leitura" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create function public.mark_notifications_read()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null;
$$;
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

-- Envia um aviso para todos os usuarios do app (so admin)
create function public.send_announcement(
  p_title text, p_body text, p_url text, p_kind text default 'manual', p_product_id uuid default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  a_id uuid;
  n int;
begin
  if not private.is_admin() then
    raise exception 'forbidden';
  end if;
  insert into public.announcements (kind, title, body, url, product_id, created_by)
  values (p_kind, trim(p_title), trim(p_body), nullif(trim(p_url), ''), p_product_id, auth.uid())
  returning id into a_id;

  insert into public.notifications (user_id, kind, title, body, url, announcement_id)
  select p.id, 'announcement', trim(p_title), trim(p_body), nullif(trim(p_url), ''), a_id
  from public.profiles p;
  get diagnostics n = row_count;

  update public.announcements set recipients = n where id = a_id;
  return n;
end;
$$;
revoke execute on function public.send_announcement(text, text, text, text, uuid) from public, anon;
grant execute on function public.send_announcement(text, text, text, text, uuid) to authenticated;

-- ---------------------------------------------------------------
-- Lembretes automaticos (chamado pelo envio a cada minuto)
-- ---------------------------------------------------------------
create function public.enqueue_reminders()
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
      sv.name || ' com ' || b.name || ' às ' || to_char(a.starts_at at time zone s.timezone, 'HH24:MI') || '. Até lá!',
      '/meus-agendamentos', a.id
    from public.appointments a
    join public.services sv on sv.id = a.service_id
    join public.barbers b on b.id = a.barber_id
    where a.status = 'scheduled'
      and a.client_id is not null
      and a.starts_at <= now() + interval '24 hours'
      and a.starts_at > now() + interval '2 hours'
      -- so para quem marcou com mais de um dia de antecedencia
      and a.created_at <= a.starts_at - interval '24 hours'
    on conflict do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end if;

  if s.remind_2h then
    insert into public.notifications (user_id, kind, title, body, url, appointment_id)
    select a.client_id, 'reminder_2h', 'Seu horário é daqui a pouco',
      sv.name || ' com ' || b.name || ' hoje às ' || to_char(a.starts_at at time zone s.timezone, 'HH24:MI') || '.',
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
revoke execute on function public.enqueue_reminders() from public, anon, authenticated;
grant execute on function public.enqueue_reminders() to service_role;

-- Separa um lote de notificacoes ainda nao enviadas (sem repetir em envios simultaneos)
create function public.claim_pending_notifications(p_limit int default 300)
returns setof public.notifications
language sql
security definer
set search_path = ''
as $$
  update public.notifications n
  set push_sent_at = now(), push_status = 'sending'
  where n.id in (
    select id from public.notifications
    where push_sent_at is null and created_at > now() - interval '6 hours'
    order by created_at
    limit p_limit
    for update skip locked
  )
  returning n.*;
$$;
revoke execute on function public.claim_pending_notifications(int) from public, anon, authenticated;
grant execute on function public.claim_pending_notifications(int) to service_role;

-- Horario cancelado ou remarcado: lembrete que ainda nao saiu nao vale mais
create function private.drop_stale_reminders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'scheduled' or new.starts_at <> old.starts_at then
    delete from public.notifications
    where appointment_id = new.id and (push_sent_at is null or read_at is null);
  end if;
  return new;
end;
$$;
create trigger appointments_drop_stale_reminders
  after update of status, starts_at on public.appointments
  for each row execute function private.drop_stale_reminders();

-- Chaves do envio (VAPID e segredo do agendador) ficam no Vault.
-- Crie com: select vault.create_secret('<valor>', 'push_dispatch_secret') e o mesmo para
-- 'push_vapid_public_key' e 'push_vapid_private_key'.
create function public.push_config()
returns json
language sql
security definer
set search_path = ''
as $$
  select json_build_object(
    'dispatch_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_dispatch_secret'),
    'vapid_public_key', (select decrypted_secret from vault.decrypted_secrets where name = 'push_vapid_public_key'),
    'vapid_private_key', (select decrypted_secret from vault.decrypted_secrets where name = 'push_vapid_private_key'),
    'vapid_subject', 'https://projeto-barber-datz.vercel.app'
  );
$$;
revoke execute on function public.push_config() from public, anon, authenticated;
grant execute on function public.push_config() to service_role;
