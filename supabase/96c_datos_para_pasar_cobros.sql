-- =====================================================================
-- SÓLO LECTURA — Datos para pasar a su mes los cobros de mantenimiento
--
-- No cambia nada. Para cada proyecto con cobros por ordenar muestra:
--   1. su plan (importe, moneda, día de cobro, desde cuándo),
--   2. todas sus facturas de mantenimiento, con lo cobrado de cada una,
--   3. los cobros por ordenar, con su id.
-- Copiá el resultado entero (CSV) y pasáselo a Claude.
-- =====================================================================

set search_path = public;

with por_ordenar as (
  select 'cobro-viejo'::text as origen, c.id, c.project_id, c.charged_on as fecha,
         c.currency::text as moneda, c.amount as monto, coalesce(c.notes, '') as detalle
    from maintenance_charges c
  union all
  select 'pago-suelto', pay.id, pay.project_id, pay.paid_date,
         pay.currency::text, pay.amount, pay.concept
    from payments pay
    join project_maintenance m on m.project_id = pay.project_id
   where pay.factura_id is null
     and (pay.concept ilike '%manten%' or pay.concept ilike '%abono%'
          or pay.concept ilike '%mensual%' or pay.concept ilike '%cuota%')
),
proyectos as (
  select distinct project_id from por_ordenar
)
select * from (
  select '1. plan' as tipo, p.name as proyecto, null::uuid as id,
         coalesce(m.start_date, m.implementation_date) as fecha,
         m.currency::text as moneda, m.amount as monto,
         m.frequency::text || ' · día ' || m.due_day ||
           coalesce(' al ' || m.due_day_to, '') || ' · ' || m.status::text as detalle
    from project_maintenance m
    join projects p on p.id = m.project_id
   where m.project_id in (select project_id from proyectos)

  union all
  select '2. factura', p.name, f.id, f.periodo, f.moneda::text, f.importe,
         f.numero || ' · emitida ' || f.emitida_on || ' · cobrado ' ||
           coalesce((select sum(case when pay.currency = f.moneda then pay.amount
                                     else coalesce(pay.applied_amount, 0) end)
                       from payments pay where pay.factura_id = f.id), 0)
    from facturas f
    join projects p on p.id = f.project_id
   where f.periodo is not null
     and f.project_id in (select project_id from proyectos)

  union all
  select '3. ' || o.origen, p.name, o.id, o.fecha, o.moneda, o.monto,
         o.detalle ||
           coalesce(' · recibo N° ' || (select r.numero::text from recibos r
                                         where r.maintenance_charge_id = o.id
                                            or r.payment_id = o.id limit 1), '')
    from por_ordenar o
    join projects p on p.id = o.project_id
) t
order by proyecto, tipo, fecha;
