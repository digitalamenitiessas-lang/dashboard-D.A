-- =====================================================================
-- PASO 45 — Cuentas que solo leen un informe
--
-- Hasta acá toda cuenta es del equipo: `authenticated` lee y escribe todas
-- las tablas. Una cuenta de cliente no puede ser `authenticated`.
--
-- Usa un rol propio, `cliente_lector`, que NO tiene permiso sobre ninguna
-- tabla. Lo único que puede hacer es llamar a `informe_compartido()`, que
-- devuelve su informe sin los bloques internos. Como arranca sin nada, una
-- tabla nueva tampoco le queda abierta por olvido.
--
-- El orden importa: primero se anota el email en `informe_lectores` y
-- DESPUÉS se crea el usuario. Así nace con el rol restringido y nunca hay
-- un momento en que vea lo demás.
--
-- Es idempotente.
-- =====================================================================

begin;
set local search_path = public;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'cliente_lector') then
    create role cliente_lector nologin noinherit;
  end if;
end $$;
grant cliente_lector to authenticator;
grant usage on schema public to cliente_lector;


-- ---------------------------------------------------------------------
-- 1. Quién lee qué. Un informe por email.
-- ---------------------------------------------------------------------
create table if not exists informe_lectores (
  email           text primary key check (email = lower(btrim(email))),
  relevamiento_id uuid not null references relevamientos (id) on delete cascade,
  informe         text not null,
  created_at      timestamptz not null default now()
);
-- Sin políticas ni permisos: se administra solo desde el SQL Editor.
alter table informe_lectores enable row level security;
revoke all on informe_lectores from public, anon, authenticated, cliente_lector;


-- ---------------------------------------------------------------------
-- 2. El rol lo pone la base
--
-- Al crear un usuario el rol se escribe más de una vez, por eso mira
-- también los cambios. Borrar a alguien de la lista le corta el informe
-- pero NO lo convierte en alguien del equipo.
-- ---------------------------------------------------------------------
create or replace function rol_de_lector()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.informe_lectores l where l.email = lower(new.email))
     or (tg_op = 'UPDATE' and old.role = 'cliente_lector') then
    new.role := 'cliente_lector';
  end if;
  return new;
end $$;

drop trigger if exists lector_rol on auth.users;
create trigger lector_rol before insert or update on auth.users
  for each row execute function rol_de_lector();

-- Un cliente no es parte del equipo: no aparece en el tablero.
create or replace function alta_de_miembro()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role = 'cliente_lector' then
    return new;
  end if;
  insert into public.miembros (user_id, nombre)
  values (new.id, coalesce(nullif(btrim(public.nombre_inicial(new.email)), ''), 'Sin nombre'))
  on conflict (user_id) do nothing;
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 3. El informe, sin lo interno
--
-- El email sale de auth.users y no de la sesión. Se devuelven solo los
-- campos que se dibujan.
-- ---------------------------------------------------------------------
create or replace function informe_compartido()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'nombre', i.datos ->> 'nombre',
    'cliente', r.cliente,
    'bloques', coalesce((
      select jsonb_agg(jsonb_build_object(
               'clave', b.clave,
               'datos', jsonb_build_object(
                 'orden', b.datos -> 'orden', 'tipo', b.datos -> 'tipo',
                 'seccion', b.datos -> 'seccion', 'titulo', b.datos -> 'titulo',
                 'texto', b.datos -> 'texto', 'columnas', b.datos -> 'columnas',
                 'filas', b.datos -> 'filas')))
        from relevamiento_items b
       where b.relevamiento_id = l.relevamiento_id
         and starts_with(b.clave, 'i:' || l.informe || ':')
         and coalesce(b.datos ->> 'borrado', 'false') <> 'true'
         and coalesce(b.datos ->> 'interno', 'false') <> 'true'
    ), '[]'::jsonb))
    from auth.users u
    join informe_lectores l on l.email = lower(u.email)
    join relevamientos r on r.id = l.relevamiento_id
    join relevamiento_items i
      on i.relevamiento_id = l.relevamiento_id and i.clave = 'i:' || l.informe
   where u.id = auth.uid()
     and coalesce(i.datos ->> 'borrado', 'false') <> 'true'
$$;


-- ---------------------------------------------------------------------
-- 4. Cerrar las funciones
--
-- En Postgres toda función nace ejecutable por PUBLIC, o sea también por
-- este rol, y las `security definer` se saltean RLS. Los roles que ya las
-- usaban las conservan con permiso explícito.
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as firma
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proowner = (select oid from pg_roles where rolname = current_user)
       and p.prokind in ('f', 'p')
       and (p.proacl is null
            or exists (select 1 from aclexplode(p.proacl) a
                        where a.grantee = 0 and a.privilege_type = 'EXECUTE'))
  loop
    execute format('grant execute on routine %s to anon, authenticated, service_role', f.firma);
    execute format('revoke execute on routine %s from public', f.firma);
  end loop;
end $$;
alter default privileges revoke execute on functions from public;

revoke execute on function informe_compartido(), rol_de_lector() from public, anon, authenticated;
grant execute on function informe_compartido() to cliente_lector;

commit;


-- ---------------------------------------------------------------------
-- 5. Verificación: `tablas` tiene que dar 0 y `funciones`, solo
-- informe_compartido (más las de extensiones, si hubiera).
-- ---------------------------------------------------------------------
select
  (select count(*) from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p')
      and has_table_privilege('cliente_lector', c.oid, 'select, insert, update, delete')) as tablas,
  (select string_agg(p.proname, ', ') from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and has_function_privilege('cliente_lector', p.oid, 'execute')) as funciones;
