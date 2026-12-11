-- =====================================================================
-- SÓLO LECTURA — Del «Total cobrado» del resumen al «Disponible» de Caja
--
-- No cambia nada. Por moneda, arranca en el Total cobrado del resumen y va
-- sumando y restando cada cosa hasta llegar al Disponible de Caja. El
-- renglón «9. DISPONIBLE» tiene que dar lo mismo que muestra Caja, y el
-- «1. TOTAL COBRADO» lo mismo que el resumen.
--
-- Disponible = cuentas activas que no son de Inversión ni de Retiros, igual
-- que la pantalla de Caja.
-- Copiá el resultado entero y pasáselo a Claude.
-- =====================================================================

set search_path = public;

with
disp as (   -- las cuentas que suman al Disponible
  select id, currency from accounts
   where not archived and kind::text not in ('Inversión', 'Retiros')
),
cobros as ( -- todo lo cobrado: pagos (con o sin proyecto) y cobros viejos de mantenimiento
  select 'pago'::text as origen, project_id, account_id, currency, amount, concept
    from payments
  union all
  select 'cobro-mant', project_id, account_id, currency, amount, 'Mantenimiento (cobro viejo)'
    from maintenance_charges
),
clasif as (
  select c.*,
         case
           when c.account_id is null                         then 'b. cobros sin cuenta asignada'
           when a.currency <> c.currency                     then 'c. cobros en una cuenta de otra moneda'
           when a.archived                                   then 'd. cobros en cuentas archivadas'
           when a.kind::text = 'Inversión'                   then 'e. cobros que entraron a Inversión'
           when a.kind::text = 'Retiros'                     then 'f. cobros que entraron a Retiros'
           else null
         end as fuera
    from cobros c
    left join accounts a on a.id = c.account_id
),
renglones as (
  -- 1. Lo que muestra el resumen: cobros con proyecto.
  select currency::text as moneda, '1. TOTAL COBRADO (resumen)' as paso, sum(amount) as importe
    from cobros where project_id is not null group by currency
  union all
  -- 2. Los cobros sin proyecto (servicios sueltos) no están en el resumen pero sí en Caja.
  select currency::text, 'a. + cobros sin proyecto (no salen en el resumen)', sum(amount)
    from cobros where project_id is null group by currency
  union all
  -- 3. Cobros que no llegan al Disponible.
  select currency::text, fuera, -sum(amount)
    from clasif where fuera is not null group by currency, fuera
  union all
  -- 4. Movimientos de Caja que tocan cuentas del Disponible, por tipo.
  select d.currency::text, 'g. ' || m.category::text || ' (entra)', sum(m.amount_in)
    from money_movements m join disp d on d.id = m.to_account_id
   group by d.currency, m.category
  union all
  select d.currency::text, 'h. ' || m.category::text || ' (sale)', -sum(m.amount_out)
    from money_movements m join disp d on d.id = m.from_account_id
   group by d.currency, m.category
),
disponible as (
  select d.currency::text as moneda,
         coalesce((select sum(c.amount) from cobros c
                    where c.account_id = d.id and c.currency = d.currency), 0)
       + coalesce((select sum(m.amount_in)  from money_movements m where m.to_account_id   = d.id), 0)
       - coalesce((select sum(m.amount_out) from money_movements m where m.from_account_id = d.id), 0)
           as saldo
    from disp d
)
select moneda, paso, importe from (
  select moneda, paso, importe from renglones
  union all
  select moneda, '9. DISPONIBLE (Caja)', sum(saldo) from disponible group by moneda
) x
order by moneda, paso;
