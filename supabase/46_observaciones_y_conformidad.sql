-- =====================================================================
-- PASO 46 — Observaciones y conformidad de quien lee un informe
--
-- La cuenta de cliente sigue sin permiso sobre ninguna tabla. Suma dos
-- funciones: dejar una observación en un bloque que ve (o en un elemento de
-- ese bloque: una tarea, un hallazgo, un paso), y leer las suyas.
-- No puede editar el informe ni ver observaciones de otras personas.
--
-- Se guardan en `relevamiento_items` con clave `o:<informe>:<id>`, así al
-- equipo le llegan con la sincronización de siempre.
--
-- También puede dar su conformidad bloque por bloque. Se guarda junto con lo
-- que decía el bloque en ese momento (clave `v:<informe>:<bloque>:<usuario>`):
-- si después cambia, la conformidad deja de valer y hay que darla de nuevo.
--
-- Correr después de 45. Es idempotente, y se puede volver a correr si ya se
-- había corrido una versión anterior.
-- =====================================================================

begin;
set local search_path = public;

drop function if exists dejar_observacion(text, text);
create or replace function dejar_observacion(p_bloque text, p_texto text, p_sobre text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email   text;
  v_lector  informe_lectores;
  v_texto   text := btrim(coalesce(p_texto, ''));
  v_sobre   text := btrim(coalesce(p_sobre, ''));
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
  -- Solo sobre un bloque que esa persona está viendo y, si nombra un
  -- elemento, uno que esté en ese bloque.
  if not exists (
    select 1 from relevamiento_items b
     where b.relevamiento_id = v_lector.relevamiento_id
       and b.clave = p_bloque
       and starts_with(b.clave, 'i:' || v_lector.informe || ':')
       and coalesce(b.datos ->> 'borrado', 'false') <> 'true'
       and coalesce(b.datos ->> 'interno', 'false') <> 'true'
       and (v_sobre = '' or exists (
             select 1
               from jsonb_array_elements(
                      case jsonb_typeof(b.datos -> 'filas') when 'array' then b.datos -> 'filas' else '[]' end) f
              where btrim(f ->> 'titulo') = v_sobre))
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
          jsonb_build_object('bloque', p_bloque, 'sobre', v_sobre, 'texto', v_texto, 'autor', v_email,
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
           'clave', o.clave, 'bloque', o.datos ->> 'bloque',
           'sobre', coalesce(o.datos ->> 'sobre', ''), 'texto', o.datos ->> 'texto',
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

-- ---------------------------------------------------------------------
-- Conformidad
-- ---------------------------------------------------------------------

-- Lo que se valida: lo que se lee en el bloque. El avance de una tarea
-- (estado, hecho) no cuenta, porque cambia sin que cambie lo acordado.
create or replace function contenido_validado(d jsonb)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'tipo', d -> 'tipo', 'titulo', d -> 'titulo', 'texto', d -> 'texto', 'columnas', d -> 'columnas',
    'filas', case jsonb_typeof(d -> 'filas') when 'array' then (
      select coalesce(jsonb_agg(f.fila - 'estado' - 'hecho' order by f.n), '[]'::jsonb)
        from jsonb_array_elements(d -> 'filas') with ordinality as f(fila, n)) end)
$$;

-- Cada bloque visible, con su huella y la conformidad de quien pregunta.
create or replace function mis_conformidades()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'bloque', b.clave,
           'huella', md5(contenido_validado(b.datos)::text),
           'dada', case when v.datos ->> 'conforme' = 'true' then v.datos ->> 'creado' end,
           'vigente', coalesce(v.datos ->> 'conforme' = 'true'
                               and v.datos -> 'contenido' = contenido_validado(b.datos), false))), '[]'::jsonb)
    from auth.users u
    join informe_lectores l on l.email = lower(u.email)
    join relevamiento_items b
      on b.relevamiento_id = l.relevamiento_id and starts_with(b.clave, 'i:' || l.informe || ':')
    left join relevamiento_items v
      on v.relevamiento_id = b.relevamiento_id
     and v.clave = 'v:' || substr(b.clave, 3) || ':' || u.id
   where u.id = auth.uid()
     and coalesce(b.datos ->> 'borrado', 'false') <> 'true'
     and coalesce(b.datos ->> 'interno', 'false') <> 'true'
$$;

-- `p_huella` es la del bloque que la persona tenía en pantalla: nadie da
-- conformidad a algo que cambió mientras lo estaba leyendo.
create or replace function dar_conformidad(p_bloque text, p_huella text, p_conforme boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email  text;
  v_lector informe_lectores;
  v_cont   jsonb;
begin
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  select * into v_lector from informe_lectores l where l.email = v_email;
  if not found then
    raise exception 'sin informe' using errcode = '42501';
  end if;
  select contenido_validado(b.datos) into v_cont
    from relevamiento_items b
   where b.relevamiento_id = v_lector.relevamiento_id
     and b.clave = p_bloque
     and starts_with(b.clave, 'i:' || v_lector.informe || ':')
     and coalesce(b.datos ->> 'borrado', 'false') <> 'true'
     and coalesce(b.datos ->> 'interno', 'false') <> 'true'
     for share;
  if not found or md5(v_cont::text) is distinct from p_huella then
    raise exception 'cambio' using errcode = '22023';
  end if;

  insert into relevamiento_items (relevamiento_id, clave, datos)
  values (v_lector.relevamiento_id, 'v:' || substr(p_bloque, 3) || ':' || auth.uid(),
          jsonb_build_object('bloque', p_bloque, 'conforme', coalesce(p_conforme, false),
                             'contenido', v_cont, 'autor', v_email, 'autor_id', auth.uid(), 'creado', now()))
  on conflict (relevamiento_id, clave) do update set datos = excluded.datos;
end $$;

revoke execute on function
    dejar_observacion(text, text, text), mis_observaciones(),
    contenido_validado(jsonb), mis_conformidades(), dar_conformidad(text, text, boolean)
  from public, anon, authenticated;
grant execute on function
    dejar_observacion(text, text, text), mis_observaciones(),
    mis_conformidades(), dar_conformidad(text, text, boolean)
  to cliente_lector;

commit;

-- Tiene que dar 0 tablas y cinco funciones: dar_conformidad,
-- dejar_observacion, informe_compartido, mis_conformidades y mis_observaciones.
select
  (select count(*) from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p')
      and has_table_privilege('cliente_lector', c.oid, 'select, insert, update, delete')) as tablas,
  (select string_agg(p.proname, ', ' order by p.proname) from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and has_function_privilege('cliente_lector', p.oid, 'execute')) as funciones;
