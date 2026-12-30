-- Solo se puede crear una cuenta con el código familiar.
-- Aquí se guarda cifrado; el código nunca va en este repositorio.
-- Para cambiarlo, en el SQL Editor de Supabase:
--   select privado.cambiar_codigo('EL-CODIGO-NUEVO');

create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table privado.registro (
  id boolean primary key default true check (id),
  codigo_hash text not null
);
alter table privado.registro enable row level security;

create function privado.normalizar(c text) returns text
language sql immutable set search_path = ''
as $$ select upper(regexp_replace(coalesce(c, ''), '[^A-Za-z0-9]', '', 'g')) $$;

create function privado.cambiar_codigo(nuevo text) returns text
language plpgsql set search_path = ''
as $$
begin
  if char_length(privado.normalizar(nuevo)) < 10 then
    raise exception 'El código debe tener al menos 10 letras o números';
  end if;
  insert into privado.registro (id, codigo_hash)
  values (true, extensions.crypt(privado.normalizar(nuevo), extensions.gen_salt('bf', 8)))
  on conflict (id) do update set codigo_hash = excluded.codigo_hash;
  return 'Código cambiado';
end $$;

create function privado.revisar_codigo() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare h text;
begin
  select codigo_hash into h from privado.registro where id;
  if h is null or extensions.crypt(privado.normalizar(new.raw_user_meta_data ->> 'codigo'), h) <> h then
    raise exception 'codigo_familiar_incorrecto';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'codigo';
  return new;
end $$;

revoke all on all functions in schema privado from public, anon, authenticated;

create trigger revisar_codigo_familiar before insert on auth.users
  for each row execute function privado.revisar_codigo();
