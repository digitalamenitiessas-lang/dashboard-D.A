-- =====================================================================
-- PASO 42 — CONTENIDO PARA INSTAGRAM
--
-- El problema (13/12/2026): @digital.amenities se publica cuando alguien
-- se acuerda. Los casos reales ya están publicados; lo que falta es
-- contenido que atraiga clientes nuevos y mantenga la cuenta activa, con
-- un ritmo fijo y sabiendo qué funciona.
--
-- El ritmo: un post por semana (miércoles) e historias dos días (martes y
-- jueves). Se publica a mano; el dashboard propone, redacta y mide.
--
-- Dos tablas:
--
--   1. `contenido_piezas`   Cada pieza, desde que es una idea hasta que
--                           está publicada, con sus números. La idea y la
--                           pieza son la misma fila en distinto estado.
--   2. `instagram_semanas`  Una fila por semana (el lunes): seguidores y
--                           consultas totales, para ver si la cuenta crece.
--
-- Requiere 28 (`miembros`, para el responsable). Es idempotente.
-- =====================================================================

set search_path = public;


-- ---------------------------------------------------------------------
-- 0. Freno de mano
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('public.miembros') is null then
    raise exception 'Falta correr 28_tablero.sql.';
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 1. Piezas
--
-- formato  historias = la secuencia de historias de un día (de 3 a 5
--          pantallas); carrusel, reel e imagen son el post de la semana.
-- tema     de qué habla. La lista vive también en `lib/contenido/datos.ts`:
--          si se suma uno, va en los dos lados.
-- estado   idea → en_produccion → lista → publicada; o descartada.
-- pantallas  las placas del carrusel o las historias del día:
--          [{ "texto": "...", "sticker": "encuesta"|"pregunta"|"link"|
--             "cuenta_regresiva"|null, "detalle": "..." }]
-- métricas se cargan a mano desde Instagram. Las del post y las de las
--          historias son distintas; las que no aplican quedan en null.
--          `consultas` es la que importa: cuántas personas escribieron
--          por esa pieza.
-- ---------------------------------------------------------------------
create table if not exists contenido_piezas (
  id              uuid primary key default gen_random_uuid(),
  titulo          text not null check (btrim(titulo) <> ''),
  formato         text not null default 'historias'
                  check (formato in ('historias', 'carrusel', 'reel', 'imagen')),
  tema            text not null default 'problema'
                  check (tema in ('problema', 'amenities_gratis', 'detras_de_escena',
                                  'tip', 'pregunta', 'caso')),
  estado          text not null default 'idea'
                  check (estado in ('idea', 'en_produccion', 'lista', 'publicada', 'descartada')),
  fecha           date,
  responsable_id  uuid references auth.users(id) on delete set null,
  herramienta     text,
  texto           text not null default '',
  pantallas       jsonb not null default '[]'::jsonb
                  check (jsonb_typeof(pantallas) = 'array'),
  guion           text not null default '',
  por_que         text not null default '',
  origen          text not null default 'manual' check (origen in ('manual', 'ia')),
  motivo_descarte text
                  check (motivo_descarte is null or motivo_descarte in
                         ('tema', 'texto', 'repetido', 'momento', 'otro')),
  url             text,
  publicada_at    timestamptz,

  -- Post
  alcance         integer check (alcance >= 0),
  me_gusta        integer check (me_gusta >= 0),
  comentarios     integer check (comentarios >= 0),
  guardados       integer check (guardados >= 0),
  compartidos     integer check (compartidos >= 0),
  visitas_perfil  integer check (visitas_perfil >= 0),
  -- Historias (el alcance es el mismo campo)
  respuestas      integer check (respuestas >= 0),
  toques_link     integer check (toques_link >= 0),
  votos           integer check (votos >= 0),
  -- Las dos
  consultas       integer check (consultas >= 0),
  metricas_at     timestamptz,

  creado_por      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists contenido_piezas_estado_fecha_idx
  on contenido_piezas (estado, fecha);
create index if not exists contenido_piezas_fecha_idx
  on contenido_piezas (fecha desc);

alter table contenido_piezas enable row level security;
drop policy if exists authenticated_all on contenido_piezas;
create policy authenticated_all on contenido_piezas
  for all to authenticated using (true) with check (true);

-- Sellos: updated_at siempre; publicada_at al pasar a publicada (y se
-- borra si se vuelve atrás); metricas_at cuando se carga algún número.
create or replace function contenido_piezas_sellos()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();

  if new.estado = 'publicada' then
    if tg_op = 'INSERT' or old.estado is distinct from 'publicada' then
      new.publicada_at := coalesce(new.publicada_at, now());
    end if;
  else
    new.publicada_at := null;
  end if;

  if tg_op = 'INSERT' then
    if coalesce(new.alcance, new.me_gusta, new.comentarios, new.guardados,
                new.compartidos, new.visitas_perfil, new.respuestas,
                new.toques_link, new.votos, new.consultas) is not null then
      new.metricas_at := now();
    end if;
  elsif (new.alcance, new.me_gusta, new.comentarios, new.guardados, new.compartidos,
         new.visitas_perfil, new.respuestas, new.toques_link, new.votos, new.consultas)
        is distinct from
        (old.alcance, old.me_gusta, old.comentarios, old.guardados, old.compartidos,
         old.visitas_perfil, old.respuestas, old.toques_link, old.votos, old.consultas)
  then
    new.metricas_at := now();
  end if;

  return new;
end $$;

drop trigger if exists contenido_piezas_sellos on contenido_piezas;
create trigger contenido_piezas_sellos
  before insert or update on contenido_piezas
  for each row execute function contenido_piezas_sellos();


-- ---------------------------------------------------------------------
-- 2. Semanas de Instagram
--
-- Se anota a mano una vez por semana. `semana` es siempre un lunes.
-- ---------------------------------------------------------------------
create table if not exists instagram_semanas (
  semana            date primary key check (extract(isodow from semana) = 1),
  seguidores        integer check (seguidores >= 0),
  consultas_totales integer check (consultas_totales >= 0),
  nota              text not null default '',
  updated_at        timestamptz not null default now()
);

alter table instagram_semanas enable row level security;
drop policy if exists authenticated_all on instagram_semanas;
create policy authenticated_all on instagram_semanas
  for all to authenticated using (true) with check (true);

drop trigger if exists instagram_semanas_updated_at on instagram_semanas;
create trigger instagram_semanas_updated_at
  before update on instagram_semanas
  for each row execute function set_updated_at();


-- ---------------------------------------------------------------------
-- 3. Verificación
--
-- Tienen que aparecer las dos tablas en true y el trigger de sellos.
-- ---------------------------------------------------------------------
select * from (
  select 1 as orden, 'contenido_piezas' as que,
         (to_regclass('public.contenido_piezas') is not null)::text as detalle
  union all
  select 2, 'instagram_semanas',
         (to_regclass('public.instagram_semanas') is not null)::text
  union all
  select 3, 'trigger de sellos',
         coalesce((select tgname from pg_trigger
                    where tgname = 'contenido_piezas_sellos' and not tgisinternal), 'FALTA')
  union all
  select 4, 'piezas cargadas', count(*)::text from contenido_piezas
) v
order by orden;
