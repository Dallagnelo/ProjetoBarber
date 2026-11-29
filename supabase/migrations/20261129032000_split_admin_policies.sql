-- Separa as politicas "for all" de escrita para nao duplicar a checagem de leitura (aviso de performance do Supabase)
do $$
declare
  t text;
  pol text;
  cond text;
begin
  for t, pol, cond in
    select * from (values
      ('barbers', 'barbeiros admin', '(select private.is_admin())'),
      ('services', 'servicos admin', '(select private.is_admin())'),
      ('barber_services', 'barber_services admin', '(select private.is_admin())'),
      ('working_hours', 'horarios admin', '(select private.is_admin())'),
      ('time_off', 'folgas escrita', '(select private.is_admin()) or barber_id = (select private.my_barber_id())')
    ) v(t, pol, cond)
  loop
    execute format('drop policy if exists %I on public.%I', pol, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', pol || ' inserir', t, cond);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', pol || ' alterar', t, cond, cond);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', pol || ' excluir', t, cond);
  end loop;
end $$;
