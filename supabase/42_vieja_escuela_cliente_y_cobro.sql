-- =====================================================================
-- PASO 42 — La Vieja Escuela: cliente asignado y noviembre cobrado
--
-- 1. Engancha el proyecto «La Vieja Escuela» a su cliente (el que ya está
--    creado: se busca por «Vieja Escuela» o por «Marco Rossi» en el nombre o
--    en la persona de contacto) y lo deja como proyecto «Para terceros».
-- 2. Crea la factura de mantenimiento de noviembre 2026 (ARS 150.000) con
--    el número que sigue, si no existe.
-- 3. Registra el cobro de ARS 150.000 que entró hoy a «Personal pay» y lo
--    imputa a esa factura. Si noviembre ya tiene un cobro, no carga otro.
--
-- Frena sin cambiar nada si no encuentra un solo cliente o la cuenta.
-- Es idempotente.
-- =====================================================================

set search_path = public;

do $$
declare
  proyecto uuid;
  cliente  uuid;
  n        int;
  cuenta   uuid;
  factura  uuid;
  ultimo   int;
  hoy      date := current_date;
begin
  select count(*), min(id::text)::uuid into n, proyecto
    from projects where name ilike '%vieja escuela%';
  if n <> 1 then
    raise exception 'Hay % proyectos «Vieja Escuela»: no sé cuál tocar.', n;
  end if;

  select count(*), min(id::text)::uuid into n, cliente
    from clients
   where name ilike '%vieja escuela%'
      or name ilike '%marco rossi%'
      or contact_person ilike '%marco rossi%';
  if n = 0 then
    raise exception 'No encontré el cliente: no hay ninguno con «Vieja Escuela» o «Marco Rossi».';
  elsif n > 1 then
    raise exception 'Encontré % clientes con «Vieja Escuela» o «Marco Rossi»: decime cuál es.', n;
  end if;

  select id into cuenta from accounts where name = 'Personal pay' and not archived;
  if cuenta is null then
    raise exception 'No encontré la cuenta activa «Personal pay».';
  end if;

  -- 1. Cliente del proyecto.
  update projects
     set client_id = cliente,
         type = 'terceros',
         owner_name = (select name from clients where id = cliente)
   where id = proyecto;

  -- 2. Factura de noviembre.
  select id into factura from facturas where project_id = proyecto and periodo = '2026-11-01';
  if factura is null then
    select coalesce(max(split_part(btrim(numero), '-', 2)::int), 0) into ultimo
      from facturas where btrim(numero) ~ '^0001-[0-9]+$';
    insert into facturas (cliente_id, project_id, numero, concepto, emitida_on, vence_on,
                          importe, moneda, notas, periodo)
    values (cliente, proyecto, '0001-' || lpad((ultimo + 1)::text, 5, '0'),
            'Mantenimiento La Vieja Escuela · noviembre de 2026',
            '2026-12-01', '2026-12-01', 150000, 'ARS', '', '2026-11-01')
    returning id into factura;
  end if;

  -- 3. El cobro, si noviembre no tiene ninguno.
  if not exists (select 1 from payments where factura_id = factura) then
    insert into payments (project_id, concept, amount, currency, applied_amount,
                          factura_id, paid_date, method, receipt, notes, account_id)
    values (proyecto, 'Mantenimiento · noviembre de 2026', 150000, 'ARS', null,
            factura, hoy, 'Transferencia', null, '', cuenta);

    update project_maintenance
       set last_collected_date = greatest(coalesce(last_collected_date, hoy), hoy)
     where project_id = proyecto;
  end if;
end $$;


-- Verificación: el cliente del proyecto, y la factura de noviembre cobrada.
select pr.name as proyecto, pr.type::text as tipo, c.name as cliente,
       f.numero, f.importe,
       (select sum(p.amount) from payments p where p.factura_id = f.id) as cobrado,
       (select a.name from payments p join accounts a on a.id = p.account_id
         where p.factura_id = f.id limit 1) as cuenta
  from projects pr
  left join clients c on c.id = pr.client_id
  left join facturas f on f.project_id = pr.id and f.periodo = '2026-11-01'
 where pr.name ilike '%vieja escuela%';
