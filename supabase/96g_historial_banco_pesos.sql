-- =====================================================================
-- SÓLO LECTURA — Todo lo que entró y salió de la cuenta archivada
-- «Banco pesos», que hoy da un saldo de ARS −400.000
--
-- No cambia nada. Un saldo negativo quiere decir que salió más de lo que
-- entró: falta registrar una entrada, o algún movimiento se cargó desde esta
-- cuenta cuando salió de otra. Copiá el resultado y pasáselo a Claude.
-- =====================================================================

set search_path = public;

with banco as (
  select id from accounts where archived and name = 'Banco pesos'
)
select fecha, tipo, detalle, entra, sale,
       sum(coalesce(entra, 0) - coalesce(sale, 0)) over (order by fecha, tipo, detalle) as saldo
  from (
    select pay.paid_date as fecha, 'cobro' as tipo,
           coalesce(p.name, 'Servicio') || ' · ' || pay.concept as detalle,
           pay.amount as entra, null::numeric as sale
      from payments pay
      left join projects p on p.id = pay.project_id
     where pay.account_id in (select id from banco)
    union all
    select c.charged_on, 'cobro', p.name || ' · Mantenimiento (cobro viejo)', c.amount, null
      from maintenance_charges c
      join projects p on p.id = c.project_id
     where c.account_id in (select id from banco)
    union all
    select m.moved_on, m.category::text,
           coalesce(nullif(m.concept, ''), '—') || ' · desde ' ||
             coalesce((select name from accounts where id = m.from_account_id), 'afuera'),
           m.amount_in, null
      from money_movements m
     where m.to_account_id in (select id from banco)
    union all
    select m.moved_on, m.category::text,
           coalesce(nullif(m.concept, ''), '—') || ' · hacia ' ||
             coalesce((select name from accounts where id = m.to_account_id), 'afuera'),
           null, m.amount_out
      from money_movements m
     where m.from_account_id in (select id from banco)
  ) t
 order by fecha, tipo, detalle;
