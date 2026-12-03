-- Lembretes pelo WhatsApp (API oficial da Meta, WhatsApp Cloud API)
-- Reaproveita a fila de notificacoes: o mesmo lembrete que vira push tambem
-- sai pelo WhatsApp quando a barbearia liga a opcao e o cliente aceitou receber.
-- As chaves da Meta ficam como segredos da Edge Function push-dispatch
-- (WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, ...), nunca no banco.

-- Cliente aceita (ou nao) receber lembretes no WhatsApp
alter table public.profiles
  add column whatsapp_opt_in boolean not null default false,
  add column whatsapp_opt_in_at timestamptz;

-- Interruptor geral da barbearia (comeca desligado)
alter table public.shop_settings
  add column whatsapp_reminders boolean not null default false;

-- Situacao do envio pelo WhatsApp de cada notificacao
alter table public.notifications
  add column wa_status text,
  add column wa_message_id text;

-- Guarda quando o cliente aceitou (prova de consentimento exigida pela Meta)
create or replace function private.stamp_whatsapp_opt_in()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.whatsapp_opt_in and not coalesce(old.whatsapp_opt_in, false) then
    new.whatsapp_opt_in_at := now();
  elsif not new.whatsapp_opt_in then
    new.whatsapp_opt_in_at := null;
  end if;
  return new;
end;
$$;
create trigger profiles_stamp_whatsapp_opt_in
  before update of whatsapp_opt_in on public.profiles
  for each row execute function private.stamp_whatsapp_opt_in();
