-- Ticket Autofactura: tablas, permisos y archivos.
-- Regla principal: cada cuenta solo puede ver y cambiar lo suyo.

create table public.perfiles (
  id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null default '' check (char_length(nombre) <= 60),
  rfc text not null default '' check (rfc = '' or rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'),
  razon_social text not null default '' check (char_length(razon_social) <= 250),
  cp text not null default '' check (cp = '' or cp ~ '^[0-9]{5}$'),
  regimen text not null default '' check (regimen = '' or regimen ~ '^[0-9]{3}$'),
  uso_cfdi text not null default 'G03' check (uso_cfdi ~ '^[A-Z]{1,2}[0-9]{2}$'),
  correo text not null default '' check (char_length(correo) <= 254),
  actualizado_en timestamptz not null default now()
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tienda text not null check (char_length(tienda) between 1 and 40),
  nombre_tienda text not null check (char_length(nombre_tienda) between 1 and 80),
  fecha date not null,
  total numeric(12,2) not null check (total > 0),
  vence date,
  estado text not null default 'pendiente' check (estado in ('pendiente','facturado')),
  campos jsonb not null default '{}'::jsonb check (jsonb_typeof(campos) = 'object' and pg_column_size(campos) < 4000),
  foto text check (foto is null or foto like user_id::text || '/%'),
  pdf text check (pdf is null or pdf like user_id::text || '/%'),
  xml text check (xml is null or xml like user_id::text || '/%'),
  uuid_fiscal text check (char_length(uuid_fiscal) <= 40),
  facturado_en timestamptz,
  creado_en timestamptz not null default now()
);
create index tickets_por_persona on public.tickets (user_id, fecha desc);

alter table public.perfiles enable row level security;
alter table public.tickets enable row level security;

create policy "perfil propio" on public.perfiles for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "tickets propios" on public.tickets for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.perfiles, public.tickets from anon, authenticated;
grant select, insert, update, delete on public.perfiles, public.tickets to authenticated;

-- Archivos privados: cada quien en la carpeta con su id. Máximo 5 MB por archivo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('archivos', 'archivos', false, 5242880,
        array['image/jpeg','application/pdf','application/xml','text/xml']);

create policy "archivos propios: ver" on storage.objects for select to authenticated
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "archivos propios: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "archivos propios: cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "archivos propios: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
