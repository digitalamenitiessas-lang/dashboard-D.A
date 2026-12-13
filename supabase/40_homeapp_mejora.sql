-- =====================================================================
-- PASO 40 — La «Mejora en el sistema de gestion» de HoMeApp, cobrada
--
-- HoMeApp pagó dos veces ARS 200.000 el 13/10: «pendiente pafo» ya salda la
-- 0001-00009 «Servicio de mejora», y «cobro fac» había quedado sin imputar.
-- Ése es el pago de la 0001-00002 «Mejora en el sistema de gestion»
-- (ARS 200.000, del 1/10), que figuraba entera en «Por cobrar».
--
-- La factura queda sin proyecto (es un servicio aparte del desarrollo), pero
-- tiene que ser del mismo cliente que el cobro.
--
-- Frena si algo no está como se espera. Es idempotente.
-- =====================================================================

set search_path = public;

do $$
declare
  f       facturas%rowtype;
  cobro   payments%rowtype;
  cliente uuid;
begin
  select * into f from facturas where numero = '0001-00002';
  if f.id is null then
    raise exception 'No encontré la factura 0001-00002.';
  end if;
  if not (f.moneda = 'ARS' and f.importe = 200000) then
    raise exception '0001-00002 está en % % y no en ARS 200.000: no se toca.',
      f.moneda, f.importe;
  end if;

  select p.* into cobro
    from payments p
    join projects pr on pr.id = p.project_id
   where pr.name = 'HoMeApp hotel mediterráneo'
     and p.paid_date = '2026-10-13'
     and p.concept = 'cobro fac'
     and p.amount = 200000 and p.currency = 'ARS';
  if cobro.id is null then
    raise exception 'No encontré el cobro «cobro fac» de HoMeApp del 13/10.';
  end if;

  if cobro.factura_id = f.id then
    return;  -- ya estaba
  elsif cobro.factura_id is not null then
    raise exception 'El cobro «cobro fac» ya salda otra factura: no se toca.';
  end if;

  select client_id into cliente from projects where id = cobro.project_id;
  if f.cliente_id is distinct from cliente then
    update facturas set cliente_id = cliente where id = f.id;
  end if;
  update payments set factura_id = f.id where id = cobro.id;
end $$;


-- Verificación: «falta» tiene que dar 0.
select f.numero, f.importe,
       round(f.importe - coalesce(sum(p.amount), 0), 2) as falta
  from facturas f
  left join payments p on p.factura_id = f.id and p.currency = f.moneda
 where f.numero = '0001-00002'
 group by f.id;
