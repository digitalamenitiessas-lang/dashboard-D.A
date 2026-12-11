-- =====================================================================
-- PASO 32 — UNA SOLA FORMA DE COBRAR EL MANTENIMIENTO
--
-- El problema real (equipo, 11/12/2026): el mantenimiento se cobraba de
-- tres formas y cada una dejaba la plata en un lugar distinto.
--
--   - Botón Cobrar de /mantenimientos → `maintenance_charges`. Tapaba el
--     mes pero no cancelaba su factura: el cliente seguía debiendo.
--   - «Agregar pago» de /cobros sin elegir factura → `payments` suelto.
--     No tapaba el mes y descontaba del pendiente del desarrollo.
--   - «Agregar pago» eligiendo la factura del mes → la buena, pero nadie
--     sabía que había que hacerlo así.
--
-- Desde ahora un cobro de mantenimiento es SIEMPRE un pago imputado a la
-- factura de su mes. La app tiene un solo formulario que elige el mes y
-- crea la factura si falta. `maintenance_charges` deja de recibir cobros
-- nuevos y lo que ya tiene se pasa, uno por uno, con la función de acá
-- (desde «Para revisar» en la app).
--
-- Requiere 16, 17, 20, 22 y 30. Es idempotente.
-- =====================================================================

set search_path = public;


-- ---------------------------------------------------------------------
-- 0. Freno de mano
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'recibos'
       and column_name = 'maintenance_charge_id'
  ) then
    raise exception 'Falta correr 30_recibos_de_mantenimiento.sql.';
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 1. El aviso de cobro, salteable
--
-- Pasar un cobro viejo inserta un pago, y cada pago nuevo avisa «Cobro
-- registrado» por push. Para un cobro que entró hace un mes eso es ruido:
-- la función de abajo marca la transacción y el aviso se calla.
-- ---------------------------------------------------------------------
create or replace function avisar_cobro()
returns trigger language plpgsql security definer set search_path = public as $$
declare proyecto text;
begin
  if coalesce(current_setting('da.sin_aviso_de_cobro', true), '') = 'si' then
    return new;
  end if;
  select name into proyecto from projects where id = new.project_id;
  perform notificar(
    'Cobro registrado · ' || coalesce(proyecto, 'sin proyecto'),
    new.concept || ' — ' || new.currency::text || ' ' ||
      to_char(new.amount, 'FM999G999G999D00'),
    '/cobros'
  );
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 2. Pasar un cobro viejo a pago imputado a la factura de su mes
--
-- Todo en una transacción: el pago nuevo copia el cobro tal cual (fecha,
-- importe, moneda, medio, cuenta, comprobante), el recibo que tuviera
-- pasa a respaldar al pago con su mismo número, y el cobro viejo se
-- borra. La caja no se mueve: la plata sigue en la misma cuenta.
--
-- `p_aplicado` sólo hace falta si el cobro entró en otra moneda que la
-- factura: cuánto salda de ella, en la moneda de la factura.
-- ---------------------------------------------------------------------
create or replace function pasar_cobro_de_mantenimiento(
  p_charge_id  uuid,
  p_factura_id uuid,
  p_aplicado   numeric default null
)
returns payments
language plpgsql
security definer
set search_path = public
as $$
declare
  cobro   maintenance_charges;
  fac     facturas;
  nuevo   payments;
begin
  select * into cobro from maintenance_charges where id = p_charge_id for update;
  if not found then
    raise exception 'Ese cobro ya no existe: puede que ya se haya pasado.';
  end if;

  select * into fac from facturas where id = p_factura_id;
  if not found then
    raise exception 'No existe la factura elegida.';
  end if;
  if fac.project_id is distinct from cobro.project_id then
    raise exception 'La factura elegida es de otro proyecto.';
  end if;
  if fac.periodo is null then
    raise exception 'La factura elegida no es de un mes de mantenimiento.';
  end if;
  if cobro.currency <> fac.moneda and coalesce(p_aplicado, 0) <= 0 then
    raise exception
      'El cobro entró en % y la factura es en %: falta cuánto salda.',
      cobro.currency, fac.moneda;
  end if;

  perform set_config('da.sin_aviso_de_cobro', 'si', true);

  insert into payments (
    project_id, concept, amount, currency, applied_amount, factura_id,
    paid_date, method, receipt, notes, account_id
  )
  values (
    cobro.project_id,
    -- El nombre del mes a mano: el idioma de to_char depende del servidor.
    'Mantenimiento · ' ||
      (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto',
             'septiembre','octubre','noviembre','diciembre'])[extract(month from fac.periodo)::int]
      || ' de ' || extract(year from fac.periodo)::int,
    cobro.amount,
    cobro.currency,
    case when cobro.currency <> fac.moneda then p_aplicado end,
    fac.id,
    cobro.charged_on,
    cobro.method,
    cobro.receipt,
    coalesce(cobro.notes, ''),
    cobro.account_id
  )
  returning * into nuevo;

  perform set_config('da.sin_aviso_de_cobro', '', true);

  update recibos
     set payment_id = nuevo.id, maintenance_charge_id = null
   where maintenance_charge_id = cobro.id;

  delete from maintenance_charges where id = cobro.id;

  return nuevo;
end $$;

revoke all on function pasar_cobro_de_mantenimiento(uuid, uuid, numeric) from public;
grant execute on function pasar_cobro_de_mantenimiento(uuid, uuid, numeric) to authenticated;


-- ---------------------------------------------------------------------
-- 3. Verificación
-- ---------------------------------------------------------------------
select
  (select count(*) from maintenance_charges)                                           as cobros_viejos_por_pasar,
  (to_regprocedure('public.pasar_cobro_de_mantenimiento(uuid,uuid,numeric)') is not null) as funcion_lista;
