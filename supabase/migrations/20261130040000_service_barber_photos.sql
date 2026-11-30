-- Fotos dos servicos e dos barbeiros
-- barbers.photo_url ja existe; services ganha o mesmo campo.
-- O campo guarda a URL completa da foto: um arquivo enviado pelo painel
-- (bucket publico "photos") ou um link de banco de imagens livre.
alter table public.services add column if not exists photo_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "fotos equipe admin inserir" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select private.is_admin()));
create policy "fotos equipe admin alterar" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (select private.is_admin()));
create policy "fotos equipe admin excluir" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (select private.is_admin()));
