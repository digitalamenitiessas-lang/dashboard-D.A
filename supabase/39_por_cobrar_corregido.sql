-- =====================================================================
-- PASO 39 — La factura de Miska que inflaba «Por cobrar»
--
-- Miska Muska 0001-00007 «Servicio de mantenimiento mensual» estaba en USD
-- por 463.500: eran los PESOS del cobro del 7/10 tipeados en una factura en
-- dólares. Ese cobro (ARS 463.500) ya salda USD 300, así que la factura pasa
-- a USD 300 y queda cancelada. Era el número loco: USD 463.200 «por
-- cobrar», pasados a pesos al dólar de hoy.
--
-- La 0001-00002 «Mejora en el sistema de gestion» (ARS 200.000, la pagó
-- HoMeApp) no se toca acá: el cobro «pendiente pafo» ya salda otra factura.
-- La consulta del final muestra las facturas de HoMeApp y qué factura salda
-- cada cobro, para decidir con datos.
--
-- Frena si la factura no está como se espera. Es idempotente.
-- =====================================================================

set search_path = public;

do $$
declare
  f facturas%rowtype;
begin
  select * into f from facturas where numero = '0001-00007';
  if f.id is null then
    raise exception 'No encontré la factura 0001-00007.';
  end if;
  if f.moneda = 'USD' and f.importe = 463500 then
    update facturas set importe = 300 where id = f.id;
  elsif not (f.moneda = 'USD' and f.importe = 300) then
    raise exception '0001-00007 está en % % y no en USD 463.500: no se toca.',
      f.moneda, f.importe;
  end if;
end $$;


-- Verificación: 0001-00007 tiene que dar «falta» 0. Además, las facturas de
-- HoMeApp y la 0001-00002, y cada cobro de HoMeApp con la factura que salda.
select '1. factura' as que, f.numero, coalesce(pr.name, '(sin proyecto)') as proyecto,
       f.emitida_on as fecha, f.moneda::text as moneda, f.importe,
       round(f.importe - coalesce(sum(case when p.currency = f.moneda then p.amount
                                           else coalesce(p.applied_amount, 0) end), 0), 2) as falta,
       coalesce(nullif(f.concepto, ''), 'sin concepto') as detalle
  from facturas f
  left join projects pr on pr.id = f.project_id
  left join payments p on p.factura_id = f.id
 where f.numero in ('0001-00002', '0001-00007')
    or pr.name = 'HoMeApp hotel mediterráneo'
 group by f.id, pr.name
union all
select '2. cobro HoMeApp', f.numero, pr.name, p.paid_date, p.currency::text, p.amount,
       null, coalesce(nullif(p.concept, ''), 'sin concepto')
  from payments p
  join projects pr on pr.id = p.project_id
  left join facturas f on f.id = p.factura_id
 where pr.name = 'HoMeApp hotel mediterráneo'
 order by que, fecha;
