-- =====================================================================
-- SÓLO LECTURA — Los dos renglones raros de la conciliación (96e)
--
-- No cambia nada. Lista:
--   - cada cobro sin cuenta asignada (no suma a ningún saldo de Caja);
--   - cada cuenta archivada con su saldo (Caja no las muestra: si tienen
--     saldo, es plata que no se ve).
-- Copiá el resultado y pasáselo a Claude.
-- =====================================================================

set search_path = public;

select * from (
  select 'cobro sin cuenta' as que,
         coalesce(p.name, 'Servicio') as donde,
         pay.paid_date as fecha,
         pay.currency::text || ' ' || pay.amount as importe,
         pay.concept as detalle
    from payments pay
    left join projects p on p.id = pay.project_id
   where pay.account_id is null
  union all
  select 'cobro sin cuenta', p.name, c.charged_on,
         c.currency::text || ' ' || c.amount, 'Mantenimiento (cobro viejo)'
    from maintenance_charges c
    join projects p on p.id = c.project_id
   where c.account_id is null
  union all
  select 'cuenta archivada', a.name || ' (' || a.kind::text || ')', null,
         a.currency::text || ' ' || (
             coalesce((select sum(pay.amount) from payments pay
                        where pay.account_id = a.id and pay.currency = a.currency), 0)
           + coalesce((select sum(c.amount) from maintenance_charges c
                        where c.account_id = a.id and c.currency = a.currency), 0)
           + coalesce((select sum(m.amount_in)  from money_movements m where m.to_account_id   = a.id), 0)
           - coalesce((select sum(m.amount_out) from money_movements m where m.from_account_id = a.id), 0)),
         'saldo hoy'
    from accounts a
   where a.archived
) t
order by que, fecha nulls last;
