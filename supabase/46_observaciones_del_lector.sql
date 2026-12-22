-- =====================================================================
-- PASO 46 — Observaciones de quien lee un informe
--
-- La cuenta de cliente sigue sin permiso sobre ninguna tabla. Suma dos
-- funciones: dejar una observación en un bloque que ve, y leer las suyas.
-- No puede editar el informe ni ver observaciones de otras personas.
--
-- Se guardan en `relevamiento_items` con clave `o:<informe>:<id>`, así al
-- equipo le llegan con la sincronización de siempre.
--
-- Correr después de 45. Es idempotente.
-- =====================================================================

begin;
set local search_path = public;

create or replace function dejar_observacion(p_bloque text, p_texto text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email   text;
  v_lector  informe_lectores;
  v_texto   text := btrim(coalesce(p_texto, ''));
begin
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  -- El candado evita que varios envíos a la vez salteen el tope de abajo.
  select * into v_lector from informe_lectores l where l.email = v_email for update;
  if not found then
    raise exception 'sin informe' using errcode = '42501';
  end if;
  if length(v_texto) not between 1 and 4000 then
    raise exception 'largo' using errcode = '22023';
  end if;
  -- Solo sobre un bloque que esa persona está viendo.
  if not exists (
    select 1 from relevamiento_items b
     where b.relevamiento_id = v_lector.relevamiento_id
       and b.clave = p_bloque
       and starts_with(b.clave, 'i:' || v_lector.informe || ':')
       and coalesce(b.datos ->> 'borrado', 'false') <> 'true'
       and coalesce(b.datos ->> 'interno', 'false') <> 'true'
  ) then
    raise exception 'bloque' using errcode = '22023';
  end if;
  if (select count(*) from relevamiento_items o
       where o.relevamiento_id = v_lector.relevamiento_id
         and starts_with(o.clave, 'o:' || v_lector.informe || ':')
         and o.datos ->> 'autor_id' = auth.uid()::text) >= 300 then
    raise exception 'tope' using errcode = '54000';
  end if;

  insert into relevamiento_items (relevamiento_id, clave, datos)
  values (v_lector.relevamiento_id,
          'o:' || v_lector.informe || ':' || gen_random_uuid(),
          jsonb_build_object('bloque', p_bloque, 'texto', v_texto, 'autor', v_email,
                             'autor_id', auth.uid(), 'creado', now()));
end $$;

create or replace function mis_observaciones()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'clave', o.clave, 'bloque', o.datos ->> 'bloque', 'texto', o.datos ->> 'texto',
           'creado', o.datos ->> 'creado',
           'atendida', coalesce(o.datos ->> 'atendida', 'false') = 'true')
         order by o.datos ->> 'creado'), '[]'::jsonb)
    from auth.users u
    join informe_lectores l on l.email = lower(u.email)
    join relevamiento_items o
      on o.relevamiento_id = l.relevamiento_id and starts_with(o.clave, 'o:' || l.informe || ':')
   where u.id = auth.uid()
     and o.datos ->> 'autor_id' = u.id::text
     and coalesce(o.datos ->> 'borrado', 'false') <> 'true'
$$;

revoke execute on function dejar_observacion(text, text), mis_observaciones()
  from public, anon, authenticated;
grant execute on function dejar_observacion(text, text), mis_observaciones() to cliente_lector;

commit;

-- Tiene que dar 0 tablas y tres funciones: informe_compartido,
-- dejar_observacion y mis_observaciones.
select
  (select count(*) from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p')
      and has_table_privilege('cliente_lector', c.oid, 'select, insert, update, delete')) as tablas,
  (select string_agg(p.proname, ', ' order by p.proname) from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and has_function_privilege('cliente_lector', p.oid, 'execute')) as funciones;
