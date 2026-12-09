-- =====================================================================
-- PASO 30 — RECIBO TAMBIÉN PARA LOS COBROS DE MANTENIMIENTO
--
-- El problema real (equipo, 09/12/2026): «cuando paguen los clientes le
-- mandemos un recibito… si marcás que es recurrente no te figura para
-- sacar el recibo».
--
-- Un recibo respaldaba sólo filas de `payments`. El mantenimiento que se
-- cobra con el botón Cobrar de /mantenimientos se guarda en otra tabla,
-- `maintenance_charges`, así que esas filas —las «Recurrente» de
-- /cobros— no tenían recibo posible.
--
-- La regla pasa a ser: todo lo que se cobra puede tener su recibo.
--
--   1. `recibos.maintenance_charge_id`: un recibo respalda UN pago o UN
--      cobro de mantenimiento, nunca los dos ni ninguno.
--   2. `emitir_recibo_mantenimiento()`: la misma foto que
--      `emitir_recibo()`, leída del cobro de mantenimiento. La
--      numeración es la misma: los recibos siguen siendo un solo
--      correlativo, vengan de donde vengan.
--
-- Igual que con los pagos, el borrado del cobro queda en `restrict`:
-- un recibo entregado no se puede quedar sin respaldo.
--
-- Requiere 22_recibos. Es idempotente.
-- =====================================================================

set search_path = public;


-- ---------------------------------------------------------------------
-- 0. Freno de mano
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('public.recibos') is null then
    raise exception 'Falta correr 22_recibos.sql.';
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 1. El recibo puede respaldar un cobro de mantenimiento
-- ---------------------------------------------------------------------
alter table recibos
  add column if not exists maintenance_charge_id uuid unique
    references maintenance_charges(id) on delete restrict;

alter table recibos alter column payment_id drop not null;

-- Exactamente uno de los dos. Los recibos que ya existen tienen
-- payment_id, así que el check entra sin tocar nada.
alter table recibos drop constraint if exists recibos_un_solo_cobro;
alter table recibos add constraint recibos_un_solo_cobro check (
  (payment_id is not null)::int + (maintenance_charge_id is not null)::int = 1
);


-- ---------------------------------------------------------------------
-- 2. Emitir el recibo de un cobro de mantenimiento
--
-- Si ya tiene recibo devuelve el que hay, igual que emitir_recibo().
-- El concepto lleva el nombre del proyecto: «Mantenimiento · Casa Fe».
-- ---------------------------------------------------------------------
create or replace function emitir_recibo_mantenimiento(p_charge_id uuid, p_notas text default '')
returns recibos
language plpgsql
security definer
set search_path = public
as $$
declare
  ya     recibos;
  cobro  record;
  nuevo  recibos;
begin
  select * into ya from recibos where maintenance_charge_id = p_charge_id;
  if found then
    return ya;
  end if;

  select mc.*, pr.name as proyecto_nombre, c.name as cliente_nombre
    into cobro
    from maintenance_charges mc
    join projects pr on pr.id = mc.project_id
    left join clients c on c.id = pr.client_id
   where mc.id = p_charge_id;

  if not found then
    raise exception 'No existe el cobro de mantenimiento %', p_charge_id;
  end if;

  if cobro.amount <= 0 then
    raise exception 'El cobro de mantenimiento % no tiene importe', p_charge_id;
  end if;

  insert into recibos (
    maintenance_charge_id, emitido_on, cliente_nombre, concepto,
    importe, moneda, notas
  )
  values (
    p_charge_id,
    current_date,
    coalesce(nullif(btrim(cobro.cliente_nombre), ''), 'Consumidor final'),
    'Mantenimiento · ' || cobro.proyecto_nombre,
    cobro.amount,
    cobro.currency,
    coalesce(p_notas, '')
  )
  returning * into nuevo;

  if to_regprocedure('public.notificar(text,text,text,text)') is not null then
    perform notificar(
      'Recibo N° ' || nuevo.numero || ' · ' || nuevo.cliente_nombre,
      nuevo.moneda::text || ' ' || to_char(nuevo.importe, 'FM999G999G999D00')
        || ' · ' || nuevo.concepto,
      '/cobros'
    );
  end if;

  return nuevo;
end $$;

revoke all on function emitir_recibo_mantenimiento(uuid, text) from public;
grant execute on function emitir_recibo_mantenimiento(uuid, text) to authenticated;


-- ---------------------------------------------------------------------
-- 3. Verificación
-- ---------------------------------------------------------------------
select
  (select count(*) from recibos)                                           as recibos_emitidos,
  (select count(*) from recibos where maintenance_charge_id is not null)   as de_mantenimiento,
  (to_regprocedure('public.emitir_recibo_mantenimiento(uuid,text)') is not null) as funcion_lista;
