-- =====================================================================
-- SÓLO LECTURA — De qué se compone el «Total cobrado» del resumen
--
-- No cambia nada. Un renglón por cobro, agrupado por proyecto, con el
-- subtotal de cada uno. Sirve para revisar contra lo que cada cliente pagó
-- de verdad: si algo está repetido o no corresponde, se ve acá.
-- =====================================================================

set search_path = public;

select proyecto, fecha, moneda, importe, concepto, cuenta
  from (
    select p.name as proyecto, pay.paid_date as fecha, pay.currency::text as moneda,
           pay.amount as importe, pay.concept as concepto,
           coalesce(a.name, 'sin cuenta') as cuenta, 0 as orden
      from payments pay
      join projects p on p.id = pay.project_id
      left join accounts a on a.id = pay.account_id
    union all
    select p.name, null, pay.currency::text, sum(pay.amount),
           '— SUBTOTAL ' || p.name || ' —', '', 1
      from payments pay
      join projects p on p.id = pay.project_id
     group by p.name, pay.currency
    union all
    select '~ TOTAL', null, pay.currency::text, sum(pay.amount), '— TOTAL COBRADO —', '', 2
      from payments pay
     where pay.project_id is not null
     group by pay.currency
  ) t
 order by proyecto, orden, fecha;
