-- =====================================================================
-- SÓLO LECTURA — Qué gastos fijos hay cargados
--
-- No cambia nada. Un renglón por gasto fijo, con de dónde salió (cargado a
-- mano o copiado de los costos de infraestructura en el paso 10) y cuántos
-- pagos tiene registrados en Caja. Copiá el resultado y pasáselo a Claude.
-- =====================================================================

set search_path = public;

select fe.id,
       fe.concept                                      as concepto,
       fe.kind::text                                   as rubro,
       coalesce(p.name, 'Estructura')                  as imputado_a,
       fe.currency::text || ' ' || fe.amount           as monto,
       fe.frequency::text || ' · día ' || fe.due_day   as frecuencia,
       fe.started_on                                   as desde,
       fe.ended_on                                     as hasta,
       case when fe.source_infra_cost_id is not null
            then 'copiado de infraestructura' else 'cargado a mano' end as origen,
       (select count(*) from money_movements mm where mm.fixed_expense_id = fe.id) as pagos,
       (select max(mm.moved_on) from money_movements mm where mm.fixed_expense_id = fe.id) as ultimo_pago,
       fe.created_at::date                             as creado
  from fixed_expenses fe
  left join projects p on p.id = fe.project_id
 order by fe.ended_on nulls first, imputado_a, concepto;
