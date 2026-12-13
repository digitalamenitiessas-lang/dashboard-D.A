-- =====================================================================
-- PASO 41 — Mantenimiento de La Vieja Escuela: ARS 150.000 por mes
--
-- El plan pasa a ARS 150.000 mensuales y activo. Las facturas de
-- mantenimiento que todavía no tienen ningún cobro se corrigen al importe
-- nuevo; las que ya tienen cobros se dejan como están (ya se cobraron así).
--
-- Si no encuentra un solo proyecto «Vieja Escuela», o el plan no tiene fecha
-- de inicio para saber desde qué mes se debe, frena sin cambiar nada.
-- Es idempotente.
-- =====================================================================

set search_path = public;

do $$
declare
  proyecto uuid;
  cuantos  int;
  plan     project_maintenance%rowtype;
begin
  select count(*), min(id::text)::uuid into cuantos, proyecto
    from projects where name ilike '%vieja escuela%';
  if cuantos <> 1 then
    raise exception 'Hay % proyectos que se llaman «Vieja Escuela»: no sé cuál tocar.', cuantos;
  end if;

  select * into plan from project_maintenance where project_id = proyecto;
  if coalesce(plan.start_date, plan.implementation_date) is null then
    raise exception 'El plan de La Vieja Escuela no tiene fecha de inicio: decime desde qué mes se cobra.';
  end if;

  update project_maintenance
     set amount = 150000, currency = 'ARS', frequency = 'Mensual',
         status = 'Activo'
   where project_id = proyecto;

  update facturas f
     set importe = 150000, moneda = 'ARS'
   where f.project_id = proyecto
     and f.periodo is not null
     and not exists (select 1 from payments p where p.factura_id = f.id);
end $$;


-- Verificación: el plan y sus facturas de mantenimiento.
select 'plan' as que, pr.name as proyecto,
       coalesce(m.start_date, m.implementation_date) as desde,
       m.currency::text as moneda, m.amount as importe,
       m.frequency::text || ' · día ' || m.due_day || ' · ' || m.status::text as detalle
  from projects pr join project_maintenance m on m.project_id = pr.id
 where pr.name ilike '%vieja escuela%'
union all
select 'factura', pr.name, f.periodo, f.moneda::text, f.importe,
       f.numero || ' · emitida ' || f.emitida_on ||
       ' · cobrado ' || coalesce((select sum(p.amount) from payments p where p.factura_id = f.id), 0)
  from facturas f join projects pr on pr.id = f.project_id
 where pr.name ilike '%vieja escuela%' and f.periodo is not null
 order by que desc, desde;
