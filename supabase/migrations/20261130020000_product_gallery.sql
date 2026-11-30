-- Mais fotos por produto (a foto principal continua em image_path)
alter table public.products
  add column gallery_paths text[] not null default '{}';
