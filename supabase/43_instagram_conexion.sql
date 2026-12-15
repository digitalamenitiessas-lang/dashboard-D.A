-- =====================================================================
-- PASO 43 — PUBLICAR EN INSTAGRAM DESDE CONTENIDO
--
-- El problema (15/12/2026): las placas ya se generan en el sistema, pero
-- después hay que bajarlas y subirlas a mano. Con la app de Meta «Digital
-- Amenities Dashboard» (Facebook Login for Business, configuración
-- «API de Instagram (inicio de sesión unificado)»), el dashboard publica
-- el post solo con «Publicar ahora».
--
-- Dos cambios:
--
--   1. `instagram_conexion`  La cuenta conectada: una sola fila. El token
--                            de Meta va CIFRADO con una clave que sale de
--                            META_APP_SECRET, que solo tiene el servidor:
--                            quien lea la tabla no puede usarlo.
--   2. `contenido_piezas.ig_media_id`  El id del post en Instagram, para
--                            no publicarlo dos veces y para traer los
--                            números más adelante.
--
-- Requiere 42. Es idempotente.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. La conexión
-- ---------------------------------------------------------------------
create table if not exists instagram_conexion (
  id             smallint primary key default 1 check (id = 1),
  ig_user_id     text not null,
  usuario        text not null,
  token_cifrado  text not null,
  -- null = el token no vence (token de usuario del sistema).
  vence_at       timestamptz,
  permisos       text[] not null default '{}',
  conectado_por  uuid references auth.users (id) on delete set null,
  conectado_at   timestamptz not null default now()
);

alter table instagram_conexion enable row level security;
drop policy if exists authenticated_all on instagram_conexion;
create policy authenticated_all on instagram_conexion
  for all to authenticated using (true) with check (true);


-- ---------------------------------------------------------------------
-- 2. El id del post
-- ---------------------------------------------------------------------
alter table contenido_piezas add column if not exists ig_media_id text;

create unique index if not exists contenido_piezas_ig_media_id_idx
  on contenido_piezas (ig_media_id) where ig_media_id is not null;


-- ---------------------------------------------------------------------
-- 3. Verificación
--
-- Tienen que aparecer las dos cosas en true.
-- ---------------------------------------------------------------------
select * from (
  select 1 as orden, 'instagram_conexion' as que,
         (to_regclass('public.instagram_conexion') is not null)::text as detalle
  union all
  select 2, 'contenido_piezas.ig_media_id',
         exists (select 1 from information_schema.columns
                  where table_name = 'contenido_piezas'
                    and column_name = 'ig_media_id')::text
) v
order by orden;
