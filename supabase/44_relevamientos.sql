-- =====================================================================
-- PASO 44 — RELEVAMIENTOS: la libreta de una visita a un cliente
--
-- DOS tablas nuevas:
--
--   relevamientos        una fila por visita o auditoría
--   relevamiento_items   todo lo que se anota adentro, una fila por dato
--
-- Por qué una fila por DATO y no un jsonb gigante por relevamiento: van
-- varias personas anotando a la vez desde su compu o su celular. Con un
-- solo blob, el que guarda último pisa lo que escribió el otro en una
-- pregunta distinta. Con una fila por clave, dos personas solo se pisan
-- si editan exactamente la misma pregunta a la vez.
--
-- `clave` dice qué es cada fila, y la arma la app (lib/relevamiento):
--
--   p:<id de pregunta>          la respuesta a una pregunta de la guía
--   r:<registro>:<uuid>         un renglón de un registro (persona, paso,
--                               archivo, hallazgo, pendiente)
--
-- Un renglón borrado NO se borra: queda con datos = {"borrado": true}.
-- Así el borrado viaja igual que cualquier otro cambio a quien tenga la
-- pantalla abierta sin conexión.
--
-- Requiere 03_schema.sql (por set_updated_at). Es idempotente.
-- =====================================================================

do $$
begin
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Falta correr 03_schema.sql: no existe set_updated_at().';
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 1. Relevamientos
-- ---------------------------------------------------------------------
create table if not exists relevamientos (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (length(btrim(nombre)) > 0),
  cliente     text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table relevamientos enable row level security;
drop policy if exists authenticated_all on relevamientos;
create policy authenticated_all on relevamientos
  for all to authenticated using (true) with check (true);

drop trigger if exists relevamientos_updated_at on relevamientos;
create trigger relevamientos_updated_at
  before update on relevamientos
  for each row execute function set_updated_at();


-- ---------------------------------------------------------------------
-- 2. Items
--
-- `updated_by` lo pone la base y no la app: así no se puede falsear ni
-- olvidar. Vale para el alta (default) y para cada cambio (trigger).
-- ---------------------------------------------------------------------
create table if not exists relevamiento_items (
  relevamiento_id uuid not null references relevamientos (id) on delete cascade,
  clave           text not null check (length(clave) between 3 and 120),
  datos           jsonb not null default '{}'::jsonb,
  updated_at      timestamptz not null default now(),
  updated_by      uuid default auth.uid(),
  primary key (relevamiento_id, clave)
);

alter table relevamiento_items enable row level security;
drop policy if exists authenticated_all on relevamiento_items;
create policy authenticated_all on relevamiento_items
  for all to authenticated using (true) with check (true);

create or replace function relevamiento_items_sellos()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

drop trigger if exists relevamiento_items_sellos on relevamiento_items;
create trigger relevamiento_items_sellos
  before update on relevamiento_items
  for each row execute function relevamiento_items_sellos();


-- ---------------------------------------------------------------------
-- 3. Verificación
--
-- Tienen que salir las dos tablas con rls = true y una política cada una.
-- ---------------------------------------------------------------------
select c.relname                as tabla,
       c.relrowsecurity         as rls,
       (select count(*) from pg_policies p
         where p.schemaname = 'public' and p.tablename = c.relname) as politicas
  from pg_class c
 where c.relnamespace = 'public'::regnamespace
   and c.relname in ('relevamientos', 'relevamiento_items')
 order by 1;
