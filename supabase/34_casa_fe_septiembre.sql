-- =====================================================================
-- PASO 34 — El último cobro por ordenar, y un concepto mal puesto
--
-- Casa Fe Pilates (confirmado por el equipo, 11/12/2026):
--   - el pago del 9/10 («Servicio mantenimiento soporte», $200.000) era
--     SEPTIEMBRE, un mes antes de que arrancara el plan. Estaba imputado a
--     la factura de octubre;
--   - el cobro del 19/11 es OCTUBRE, pagado tarde.
--   Se crea la factura de septiembre, el pago del 9/10 pasa ahí y el cobro
--   del 19/11 pasa a octubre.
--
-- MALALA: el pago de noviembre registrado hoy quedó con el concepto
-- «Mantenimiento · diciembre de 2026» y paga noviembre.
--
-- Requiere 32. Es idempotente. No manda avisos push.
-- =====================================================================

set search_path = public;

do $$
declare
  casafe   uuid := (select project_id from facturas where id = 'cf369886-3483-497b-8ca1-d2cb0701c38e');
  proy     projects;
  plan     project_maintenance;
  sep      uuid;
  ultimo   int;
begin
  if to_regprocedure('public.pasar_cobro_de_mantenimiento(uuid,uuid,numeric)') is null then
    raise exception 'Falta correr 32_un_solo_cobro_de_mantenimiento.sql.';
  end if;

  -- 1. La factura de septiembre de Casa Fe, si no existe.
  select id into sep from facturas where project_id = casafe and periodo = '2026-09-01';
  if sep is null then
    select * into proy from projects where id = casafe;
    select * into plan from project_maintenance where project_id = casafe;
    select coalesce(max(split_part(btrim(numero), '-', 2)::int), 0) into ultimo
      from facturas where btrim(numero) ~ '^0001-[0-9]+$';
    insert into facturas (cliente_id, project_id, numero, concepto, emitida_on, vence_on,
                          importe, moneda, notas, periodo)
    values (proy.client_id, casafe, '0001-' || lpad((ultimo + 1)::text, 5, '0'),
            'Mantenimiento ' || proy.name || ' · septiembre de 2026',
            '2026-10-01', '2026-10-10', plan.amount, plan.currency,
            'Mes previo al arranque del plan, pagado el 9/10.', '2026-09-01')
    returning id into sep;
  end if;

  -- 2. El pago del 9/10 pasa de octubre a septiembre.
  update payments
     set factura_id = sep
   where project_id = casafe
     and factura_id = 'cf369886-3483-497b-8ca1-d2cb0701c38e'
     and paid_date = '2026-10-09';

  -- 3. El cobro del 19/11 pasa a octubre.
  if exists (select 1 from maintenance_charges where id = '61f4e605-09a3-4774-9ad7-ddc9079e50f2') then
    perform pasar_cobro_de_mantenimiento('61f4e605-09a3-4774-9ad7-ddc9079e50f2',
                                         'cf369886-3483-497b-8ca1-d2cb0701c38e', null);
  end if;

  -- 4. MALALA: el concepto del pago de noviembre.
  update payments
     set concept = 'Mantenimiento · noviembre de 2026'
   where factura_id = '15cf73ca-419e-45d6-b985-c69ea53b3433'
     and concept = 'Mantenimiento · diciembre de 2026';
end $$;


-- ---------------------------------------------------------------------
-- Verificación: los meses de Casa Fe y MALALA, y lo que queda por ordenar
-- (tiene que dar 0).
-- ---------------------------------------------------------------------
select p.name as proyecto,
       f.periodo as mes,
       f.numero,
       f.moneda::text || ' ' || f.importe as importe,
       coalesce(sum(pay.amount), 0) as cobrado,
       string_agg(to_char(pay.paid_date, 'DD/MM') || ' (' || pay.concept || ')',
                  ' + ' order by pay.paid_date) as pagos,
       (select count(*) from maintenance_charges) as cobros_viejos_por_ordenar
  from facturas f
  join projects p on p.id = f.project_id
  left join payments pay on pay.factura_id = f.id
 where f.periodo is not null
   and p.name in ('Casa Fe Pilates', 'MALALA')
 group by p.name, f.periodo, f.numero, f.moneda, f.importe
 order by p.name, f.periodo;
