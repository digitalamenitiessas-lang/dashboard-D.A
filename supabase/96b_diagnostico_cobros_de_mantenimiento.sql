-- =====================================================================
-- DIAGNÓSTICO — Cómo están cargados los cobros de mantenimiento
--
-- Sólo lee: no modifica nada. Es el punto de partida para unificar
-- Cobros y Mantenimientos. Devuelve un solo listado, una fila por cobro
-- que hay que mirar, con el motivo.
--
--   A. Cobrados desde Mantenimientos (tabla maintenance_charges): tapan
--      el mes en /mantenimientos pero no cancelan la factura del mes,
--      que sigue figurando como deuda del cliente.
--   B. Pagos sin proyecto: no se sabe de qué son.
--   C. Pagos que parecen de mantenimiento (el concepto lo dice) pero no
--      están imputados a ninguna factura: no tapan el mes y descuentan
--      del pendiente del desarrollo.
--   D. Facturas de mantenimiento todavía abiertas.
-- =====================================================================

set search_path = public;

with
a as (
  select 'A. Cobro desde Mantenimientos' as caso,
         p.name as proyecto,
         mc.charged_on as fecha,
         mc.currency::text as moneda,
         mc.amount as monto,
         'Cuota de mantenimiento' as detalle
    from maintenance_charges mc
    join projects p on p.id = mc.project_id
),
b as (
  select 'B. Pago sin proyecto' as caso,
         coalesce(c.name, '—') as proyecto,
         pay.paid_date as fecha,
         pay.currency::text as moneda,
         pay.amount as monto,
         pay.concept as detalle
    from payments pay
    left join facturas f on f.id = pay.factura_id
    left join clients c on c.id = f.cliente_id
   where pay.project_id is null
),
c as (
  select 'C. Parece mantenimiento y no salda factura' as caso,
         p.name as proyecto,
         pay.paid_date as fecha,
         pay.currency::text as moneda,
         pay.amount as monto,
         pay.concept as detalle
    from payments pay
    join projects p on p.id = pay.project_id
   where pay.factura_id is null
     and (pay.concept ilike '%manten%' or pay.concept ilike '%abono%'
          or pay.concept ilike '%mensual%' or pay.concept ilike '%cuota%')
),
d as (
  select 'D. Factura de mantenimiento abierta' as caso,
         p.name as proyecto,
         f.periodo as fecha,
         f.moneda::text as moneda,
         f.importe as monto,
         f.numero || ' · ' || coalesce(f.concepto, '') as detalle
    from facturas f
    join projects p on p.id = f.project_id
   where f.periodo is not null
     and f.importe > coalesce((
           select sum(case when pay.currency = f.moneda then pay.amount
                           else coalesce(pay.applied_amount, 0) end)
             from payments pay where pay.factura_id = f.id), 0)
)
select * from (
  select * from a union all
  select * from b union all
  select * from c union all
  select * from d
) t
order by caso, proyecto, fecha desc;
