-- A trava de papel so vale para usuarios do app (authenticated/anon).
-- Assim o SQL Editor do Supabase consegue promover o primeiro admin.
create or replace function private.protect_profile_role()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and current_user in ('authenticated', 'anon')
     and not private.is_admin() then
    raise exception 'Somente admin pode alterar o papel do usuario';
  end if;
  return new;
end;
$$;
