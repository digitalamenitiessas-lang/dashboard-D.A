-- =====================================================================
-- 96i — De dónde sale «Por cobrar» del resumen (SOLO LECTURA)
--
-- «Por cobrar» suma lo que falta de cada factura ya emitida que no está
-- cancelada. Una factura figura abierta si los cobros no están IMPUTADOS a
-- ella, aunque el cliente ya haya pagado (un cobro cargado «sin imputar»).
--
-- Lista:
--   1. cada factura abierta con su saldo;
--   2. los cobros SIN factura de esos mismos proyectos, que son los
--      candidatos a ser el pago de esas facturas.
-- =====================================================================

set search_path = public;

with saldo as (
  select f.id, f.numero, f.project_id, f.concepto, f.moneda, f.importe,
         f.emitida_on, f.vence_on, f.periodo,
         coalesce(sum(case when p.currency = f.moneda then p.amount
                           else coalesce(p.applied_amount, 0) end), 0) as imputado
    from facturas f
    left join payments p on p.factura_id = f.id
   group by f.id
),
abiertas as (
  select * from saldo
   where emitida_on <= current_date
     and round(imputado, 2) < round(importe, 2)
)
select '1. factura abierta' as que,
       coalesce(pr.name, '(sin proyecto)') as proyecto,
       a.numero as numero,
       a.emitida_on as fecha,
       a.moneda::text as moneda,
       a.importe as importe,
       round(a.importe - a.imputado, 2) as falta,
       case when a.periodo is null then 'desarrollo/otro' else 'mantenimiento ' || to_char(a.periodo, 'MM/YYYY') end
         || ' · ' || coalesce(nullif(a.concepto, ''), 'sin concepto') as detalle
  from abiertas a
  left join projects pr on pr.id = a.project_id
union all
select '2. cobro sin factura',
       pr.name,
       null,
       p.paid_date,
       p.currency::text,
       p.amount,
       null,
       coalesce(nullif(p.concept, ''), 'sin concepto')
  from payments p
  join projects pr on pr.id = p.project_id
 where p.factura_id is null
   and p.project_id in (select project_id from abiertas)
order by proyecto, que, fecha;
