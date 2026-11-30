-- =====================================================================
-- PASO 29 — VISITAS DE LA WEB (digitalamenities.com.ar)
--
-- Para saber qué trae gente a la web: qué páginas y herramientas se usan,
-- de dónde llegan y cuántos terminan abriendo «Contanos tu proyecto».
--
-- Sin cookies y sin datos personales:
--   - no se guarda la IP ni el navegador;
--   - «sesion» es un número al azar que vive en la pestaña
--     (sessionStorage) y se pierde al cerrarla: sirve para contar visitas,
--     no para seguir a nadie de un día para otro.
--
-- Cómo llega cada visita: el navegador le avisa al servidor de la propia
-- web (/api/v), y ese servidor llama a `registrar_evento_web()` con la
-- clave anon. Nadie puede insertar directo en la tabla: la función valida
-- cada dato y descarta lo que no tiene forma de ruta o de evento.
--
-- Las estadísticas se ven en el dashboard, página «Web», con
-- `resumen_web(dias)`.
--
-- Los eventos de más de 400 días se borran solos todas las madrugadas.
--
-- Es idempotente.
-- =====================================================================

set search_path = public;


-- ---------------------------------------------------------------------
-- 1. La tabla
-- ---------------------------------------------------------------------
create table if not exists web_eventos (
  id          bigint generated always as identity primary key,
  creado      timestamptz not null default now(),
  tipo        text not null check (tipo in ('vista', 'evento')),
  nombre      text check (nombre is null or nombre ~ '^[a-z0-9_]{2,40}$'),
  ruta        text not null check (char_length(ruta) between 1 and 200),
  referente   text check (referente is null or char_length(referente) <= 100),
  dispositivo text check (dispositivo is null or dispositivo in ('celular', 'tablet', 'compu')),
  sesion      text check (sesion is null or char_length(sesion) <= 40)
);

create index if not exists web_eventos_creado on web_eventos (creado desc);

alter table web_eventos enable row level security;

-- Leen los del equipo; escribir, solo la función de abajo.
drop policy if exists web_eventos_leer on web_eventos;
create policy web_eventos_leer on web_eventos
  for select to authenticated using (true);

revoke insert, update, delete on web_eventos from anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. Registrar (la llama el servidor de la web, con la clave anon)
-- ---------------------------------------------------------------------
create or replace function registrar_evento_web(
  p_tipo text,
  p_nombre text,
  p_ruta text,
  p_referente text,
  p_dispositivo text,
  p_sesion text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Lo que no tiene forma se descarta en silencio: es spam o un error, y
  -- en ningún caso vale la pena romperle la página a nadie por eso.
  if p_tipo not in ('vista', 'evento') then return; end if;
  if p_tipo = 'evento' and (p_nombre is null or p_nombre !~ '^[a-z0-9_]{2,40}$') then return; end if;
  if p_ruta is null or p_ruta !~ '^/[A-Za-z0-9/_.-]{0,199}$' then return; end if;

  insert into web_eventos (tipo, nombre, ruta, referente, dispositivo, sesion)
  values (
    p_tipo,
    case when p_tipo = 'evento' then p_nombre end,
    p_ruta,
    nullif(left(lower(regexp_replace(coalesce(p_referente, ''), '[^a-zA-Z0-9.-]', '', 'g')), 100), ''),
    case when p_dispositivo in ('celular', 'tablet', 'compu') then p_dispositivo end,
    nullif(left(regexp_replace(coalesce(p_sesion, ''), '[^a-zA-Z0-9-]', '', 'g'), 40), '')
  );
end $$;

revoke all on function registrar_evento_web(text, text, text, text, text, text) from public;
grant execute on function registrar_evento_web(text, text, text, text, text, text) to anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. Resumen para el dashboard
--
-- Todo en hora de Tucumán. «visitas» cuenta sesiones distintas; «vistas»,
-- páginas vistas. El período anterior (los N días antes) es para
-- comparar.
-- ---------------------------------------------------------------------
create or replace function resumen_web(p_dias int default 30)
returns json
language sql
stable
security invoker
set search_path = public
as $$
  with params as (
    select greatest(1, least(coalesce(p_dias, 30), 400)) as dias,
           (now() at time zone 'America/Argentina/Tucuman')::date as hoy
  ),
  rango as (
    select hoy - dias + 1 as desde, hoy as hasta, dias from params
  ),
  ev as (
    select e.*, (e.creado at time zone 'America/Argentina/Tucuman')::date as dia
      from web_eventos e, rango r
     where e.creado >= ((r.desde - r.dias)::timestamp at time zone 'America/Argentina/Tucuman')
  ),
  actual as (select ev.* from ev, rango r where ev.dia >= r.desde),
  previo as (select ev.* from ev, rango r where ev.dia < r.desde),
  totales as (
    select
      (select count(*) from actual where tipo = 'vista') as vistas,
      (select count(distinct sesion) from actual where tipo = 'vista') as visitas,
      (select count(*) from actual where nombre = 'contacto_abierto') as contacto_abierto,
      (select count(*) from actual where nombre = 'contacto_enviado') as contacto_enviado,
      (select count(*) from previo where tipo = 'vista') as vistas_previo,
      (select count(distinct sesion) from previo where tipo = 'vista') as visitas_previo
  ),
  dias as (
    select d::date as dia from rango r, generate_series(r.desde, r.hasta, interval '1 day') d
  ),
  por_dia as (
    select dias.dia,
           count(a.id) filter (where a.tipo = 'vista') as vistas,
           count(distinct a.sesion) filter (where a.tipo = 'vista') as visitas
      from dias left join actual a on a.dia = dias.dia
     group by dias.dia
     order by dias.dia
  ),
  paginas as (
    select ruta, count(*) as vistas, count(distinct sesion) as visitas
      from actual where tipo = 'vista'
     group by ruta order by visitas desc, vistas desc limit 20
  ),
  referentes as (
    select coalesce(referente, 'directo') as referente, count(distinct sesion) as visitas
      from actual where tipo = 'vista'
     group by 1 order by visitas desc limit 12
  ),
  dispositivos as (
    select coalesce(dispositivo, 'otro') as dispositivo, count(distinct sesion) as visitas
      from actual where tipo = 'vista'
     group by 1 order by visitas desc
  ),
  eventos as (
    select nombre, count(*) as cantidad
      from actual where tipo = 'evento'
     group by nombre order by cantidad desc
  )
  select json_build_object(
    'dias', (select dias from rango),
    'desde', (select desde from rango),
    'totales', (select row_to_json(totales) from totales),
    'por_dia', coalesce((select json_agg(por_dia) from por_dia), '[]'::json),
    'paginas', coalesce((select json_agg(paginas) from paginas), '[]'::json),
    'referentes', coalesce((select json_agg(referentes) from referentes), '[]'::json),
    'dispositivos', coalesce((select json_agg(dispositivos) from dispositivos), '[]'::json),
    'eventos', coalesce((select json_agg(eventos) from eventos), '[]'::json)
  );
$$;

-- Supabase le da EXECUTE a anon directamente (no vía public), así que hay
-- que sacárselo a anon por nombre. Igual no vería nada: la tabla solo la
-- leen los autenticados.
revoke all on function resumen_web(int) from public;
revoke all on function resumen_web(int) from anon;
grant execute on function resumen_web(int) to authenticated;


-- ---------------------------------------------------------------------
-- 4. Limpieza: más de 400 días no se guardan (4:30 de Tucumán)
-- ---------------------------------------------------------------------
select cron.unschedule('limpiar-web-eventos')
 where exists (select 1 from cron.job where jobname = 'limpiar-web-eventos');

select cron.schedule('limpiar-web-eventos', '30 7 * * *', $cron$
  delete from web_eventos where creado < now() - interval '400 days';
$cron$);


-- ---------------------------------------------------------------------
-- 5. Verificación: prueba la función y borra la prueba
-- ---------------------------------------------------------------------
select registrar_evento_web('vista', null, '/prueba-paso-29', 'instagram.com', 'celular', 'prueba-29');
select registrar_evento_web('vista', null, 'no es una ruta', null, null, null);

-- Un solo select al final (el SQL Editor muestra solo el último): borra la
-- fila de prueba y en la misma consulta cuenta cuántas había.
with borradas as (
  delete from web_eventos where ruta = '/prueba-paso-29' returning 1
)
select 'filas de prueba (tiene que dar 1)' as que,
       (select count(*) from borradas)::text as detalle
union all
select 'resumen de hoy (incluye la prueba)', (resumen_web(1) -> 'totales')::text
union all
select 'limpieza programada (tiene que dar 1)', count(*)::text
  from cron.job where jobname = 'limpiar-web-eventos';
