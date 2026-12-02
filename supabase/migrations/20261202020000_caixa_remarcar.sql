-- Painel: forma de pagamento (fechamento do caixa) e aviso ao cliente quando a barbearia remarca

-- ---------------------------------------------------------------
-- Forma de pagamento: atendimentos e pedidos de produtos
-- ---------------------------------------------------------------
create type public.payment_method as enum ('pix', 'dinheiro', 'debito', 'credito');

alter table public.appointments add column payment_method public.payment_method;
alter table public.orders add column payment_method public.payment_method;

-- Pedidos so mudam por funcao (sem update direto): esta grava a forma de pagamento
create or replace function public.set_order_payment(p_order uuid, p_method public.payment_method)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Sem permissao' using errcode = '42501';
  end if;
  update public.orders set payment_method = p_method where id = p_order;
end;
$$;
revoke execute on function public.set_order_payment(uuid, public.payment_method) from public, anon;
grant execute on function public.set_order_payment(uuid, public.payment_method) to authenticated;

-- ---------------------------------------------------------------
-- Remarcado pela barbearia: avisa o cliente no app
-- (quando o proprio cliente remarca, o app cria outro agendamento, entao nao cai aqui)
-- ---------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('reminder_day', 'reminder_2h', 'announcement', 'review', 'waitlist', 'rescheduled'));

create or replace function private.notify_rescheduled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.client_id is null
     or new.status <> 'scheduled'
     or new.client_id = (select auth.uid())
     or (new.starts_at = old.starts_at and new.barber_id = old.barber_id) then
    return new;
  end if;

  insert into public.notifications (user_id, kind, title, body, url, appointment_id)
  select new.client_id, 'rescheduled', 'Seu horário mudou',
    coalesce(new.services_label, 'Seu horário') || ' com ' || b.name || ' ficou para '
      || to_char(new.starts_at at time zone s.timezone, 'DD/MM "às" HH24:MI') || '.',
    '/meus-agendamentos', new.id
  from public.barbers b, public.shop_settings s
  where b.id = new.barber_id
  limit 1
  on conflict (appointment_id, kind) where appointment_id is not null do update
    set title = excluded.title,
        body = excluded.body,
        created_at = now(),
        read_at = null,
        push_sent_at = null,
        push_status = null;
  return new;
end;
$$;

create trigger appointments_notify_rescheduled
  after update of starts_at, barber_id on public.appointments
  for each row execute function private.notify_rescheduled();
