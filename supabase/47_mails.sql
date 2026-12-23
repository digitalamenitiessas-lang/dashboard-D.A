-- =====================================================================
-- PASO 47 — MAILS A CLIENTES
--
-- El dashboard empieza a mandar mails: el recibo de un cobro y, con un
-- botón, recordatorios de pago. Los manda el servidor de Next con Resend
-- (la misma cuenta y el mismo dominio verificado que usa la landing). La
-- base no manda nada: sólo guarda qué se mandó.
--
-- Tres piezas:
--
--   `mails_enviados`     Un renglón por mail que salió (o que se intentó
--                        mandar y falló). Es el registro que se ve en la
--                        ficha del cliente y la marca «enviado» del cobro.
--                        Guarda una copia en texto de lo que se mandó: si
--                        el cliente dice «nunca me llegó» o «me dijeron
--                        otro monto», la respuesta está acá.
--
--   cliente_del_recibo() Un solo lugar que decide a qué cliente le
--                        corresponde un recibo. La misma regla que usa
--                        emitir_recibo(): el cliente de la factura si la
--                        hay, si no el del proyecto.
--
--   aviso de fallo       Si un mail no sale, entra un push al equipo. Un
--                        recibo que el cliente cree que le mandamos y no
--                        le llegó es peor que no haberlo mandado.
--
-- Requiere 03 (clients, projects, payments), 20 (notificar), 22 y 30
-- (recibos). Es idempotente.
-- =====================================================================

set search_path = public;


-- ---------------------------------------------------------------------
-- 1. El registro
--
-- `tipo` es texto con check y no un enum: van a aparecer tipos nuevos
-- (propuesta, aviso de vencimiento) y agregar un valor a un check es un
-- `drop constraint` + `add constraint`, sin el baile de los enums.
--
-- `redirigido_a` queda lleno cuando el servidor tenía MAIL_REDIRIGIR_A
-- (pruebas): el mail se armó para `destinatario` pero en realidad fue a
-- esa otra dirección. Así un renglón de prueba nunca se confunde con un
-- envío real.
--
-- Las referencias son `set null`: borrar un cliente o un cobro no tiene
-- que borrar la constancia de que se le escribió.
-- ---------------------------------------------------------------------
create table if not exists mails_enviados (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null,
  client_id     uuid references clients(id)  on delete set null,
  project_id    uuid references projects(id) on delete set null,
  recibo_id     uuid references recibos(id)  on delete set null,

  destinatario  text not null,
  asunto        text not null,
  -- Lo que decía el mail, en texto plano.
  cuerpo        text not null default '',
  adjunto       text not null default '',

  estado        text not null,
  proveedor_id  text,
  error         text,
  redirigido_a  text,
  enviado_por   text not null default '',
  created_at    timestamptz not null default now()
);

alter table mails_enviados drop constraint if exists mails_enviados_tipo_check;
alter table mails_enviados add constraint mails_enviados_tipo_check
  check (tipo in ('recibo', 'recordatorio', 'mensaje'));

alter table mails_enviados drop constraint if exists mails_enviados_estado_check;
alter table mails_enviados add constraint mails_enviados_estado_check
  check (estado in ('enviado', 'fallo'));

create index if not exists mails_enviados_cliente_idx
  on mails_enviados (client_id, created_at desc);
create index if not exists mails_enviados_recibo_idx
  on mails_enviados (recibo_id) where recibo_id is not null;

alter table mails_enviados enable row level security;
drop policy if exists authenticated_all on mails_enviados;
create policy authenticated_all on mails_enviados
  for all to authenticated using (true) with check (true);

comment on table mails_enviados is
  'Un renglón por mail a un cliente (enviado o fallido). Lo escribe el '
  'servidor del dashboard después de hablar con Resend.';


-- ---------------------------------------------------------------------
-- 2. ¿De qué cliente es este recibo?
--
-- Devuelve también el proyecto, que va al registro. Si el cobro no tiene
-- cliente (proyecto propio o sin cliente vinculado) devuelve client_id
-- null y la pantalla explica que no hay a quién mandárselo.
-- ---------------------------------------------------------------------
create or replace function cliente_del_recibo(p_recibo_id uuid)
returns table (client_id uuid, project_id uuid)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  r      recibos;
  v_proj uuid;
  v_fac  uuid;
  v_cli  uuid;
begin
  select * into r from recibos where id = p_recibo_id;
  if not found then
    return;
  end if;

  if r.payment_id is not null then
    select p.project_id, p.factura_id into v_proj, v_fac
      from payments p where p.id = r.payment_id;
  elsif r.maintenance_charge_id is not null then
    select c.project_id into v_proj
      from maintenance_charges c where c.id = r.maintenance_charge_id;
  end if;

  if v_fac is not null and to_regclass('public.facturas') is not null then
    execute 'select cliente_id from facturas where id = $1' into v_cli using v_fac;
  end if;

  if v_cli is null and v_proj is not null then
    select pr.client_id into v_cli from projects pr where pr.id = v_proj;
  end if;

  client_id  := v_cli;
  project_id := v_proj;
  return next;
end $$;

revoke all on function cliente_del_recibo(uuid) from public;
grant execute on function cliente_del_recibo(uuid) to authenticated;


-- ---------------------------------------------------------------------
-- 3. Si un mail falla, que el equipo se entere
-- ---------------------------------------------------------------------
create or replace function avisar_mail_fallido()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'fallo' then
    perform notificar(
      'No salió un mail · ' || new.destinatario,
      new.asunto || coalesce(' — ' || left(new.error, 120), ''),
      case when new.client_id is not null
           then '/clientes/' || new.client_id else '/cobros' end
    );
  end if;
  return new;
end $$;

drop trigger if exists mails_enviados_avisar on mails_enviados;
create trigger mails_enviados_avisar after insert on mails_enviados
  for each row execute function avisar_mail_fallido();


-- ---------------------------------------------------------------------
-- 4. Verificación
-- ---------------------------------------------------------------------
select
  (to_regclass('public.mails_enviados') is not null)                   as tabla_lista,
  (select count(*) from mails_enviados)                                as mails_registrados,
  (to_regprocedure('public.cliente_del_recibo(uuid)') is not null)     as funcion_lista,
  (select count(*) from pg_trigger where tgname = 'mails_enviados_avisar') as trigger_listo,
  (select count(*) from clients where btrim(email) <> '')              as clientes_con_mail,
  (select count(*) from clients)                                       as clientes;
