-- Agenda o envio de notificacoes a cada minuto (pg_cron + pg_net chamam a Edge Function push-dispatch).
-- O endereco da funcao e o segredo vem do Vault ('push_dispatch_url' e 'push_dispatch_secret').
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'push-dispatch',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'push_dispatch_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-dispatch-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_dispatch_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'push_dispatch_url');
  $$
);
