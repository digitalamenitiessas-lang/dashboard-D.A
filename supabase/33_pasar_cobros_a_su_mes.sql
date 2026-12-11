-- =====================================================================
-- PASO 33 — Pasar a su mes los cobros de mantenimiento cargados de antes
--
-- Datos del 96c (11/12/2026) y lo que confirmó el equipo:
--
--   HoMeApp    7/9  pago   $200.000  → septiembre (antes del plan, se pagó igual)
--              13/11 cobro $200.000  → octubre
--              10/12 pago  $200.000  → noviembre
--   LowFrost   9/9  cobro  $150.000  → septiembre
--              6/11 cobro  $150.000  → octubre
--   Casa Fe    9/12 cobro  $200.000  → noviembre (recibo N° 8, lo conserva)
--   Miska      9/12 pago   ARS 493.500 → noviembre, salda USD 300
--   MALALA     6/11 entraron $300.000: mantenimiento de octubre + una feature.
--              La factura de octubre es de $300.000 justamente por eso.
--              Estaban cargados como un pago imputado a NOVIEMBRE y un cobro
--              suelto: los dos van a octubre. Noviembre lo pagaron aparte y
--              se acaba de registrar: si quedó en la factura de diciembre o
--              sin factura, pasa a la de noviembre.
--
-- Queda AFUERA el cobro de Casa Fe del 19/11: es octubre, pero la factura de
-- octubre ya está cobrada por otro pago. Se decide después: la verificación
-- del final muestra ese otro pago con su fecha y su concepto.
--
-- Las facturas de meses que no tienen se crean igual que las genera la app.
-- Ningún paso manda avisos push. Requiere el paso 32. Es idempotente: lo que
-- ya está hecho se saltea.
-- =====================================================================

set search_path = public;

do $$
begin
  if to_regprocedure('public.pasar_cobro_de_mantenimiento(uuid,uuid,numeric)') is null then
    raise exception 'Falta correr 32_un_solo_cobro_de_mantenimiento.sql.';
  end if;
end $$;


-- ---------------------------------------------------------------------
-- Ayudantes de esta corrida (viven sólo en esta sesión)
-- ---------------------------------------------------------------------

create or replace function pg_temp.nombre_mes(p date) returns text
language sql immutable as $$
  select (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto',
                'septiembre','octubre','noviembre','diciembre'])[extract(month from p)::int]
         || ' de ' || extract(year from p)::int
$$;

-- La factura del mes: la que ya existe o una nueva con el número que sigue.
create or replace function pg_temp.factura_del_mes(
  p_project uuid, p_periodo date, p_emitida date, p_vence date
) returns uuid
language plpgsql as $$
declare
  fid    uuid;
  proy   projects;
  plan   project_maintenance;
  ultimo int;
begin
  select id into fid from facturas where project_id = p_project and periodo = p_periodo;
  if found then return fid; end if;

  select * into proy from projects where id = p_project;
  select * into plan from project_maintenance where project_id = p_project;
  if proy.client_id is null then
    raise exception 'El proyecto % no tiene cliente: no se le puede emitir la factura.', proy.name;
  end if;

  select coalesce(max(split_part(btrim(numero), '-', 2)::int), 0) into ultimo
    from facturas where btrim(numero) ~ '^0001-[0-9]+$';

  insert into facturas (cliente_id, project_id, numero, concepto, emitida_on, vence_on,
                        importe, moneda, notas, periodo)
  values (proy.client_id, p_project, '0001-' || lpad((ultimo + 1)::text, 5, '0'),
          'Mantenimiento ' || proy.name || ' · ' || pg_temp.nombre_mes(p_periodo),
          p_emitida, p_vence, plan.amount, plan.currency, '', p_periodo)
  returning id into fid;
  return fid;
end $$;

-- Imputar un pago suelto (o mal imputado) a la factura de su mes.
create or replace function pg_temp.imputar(p_payment uuid, p_factura uuid, p_aplicado numeric)
returns void
language plpgsql as $$
declare per date;
begin
  select periodo into per from facturas where id = p_factura;
  update payments
     set factura_id = p_factura,
         applied_amount = p_aplicado,
         concept = case when btrim(lower(concept)) = 'mantenimiento'
                        then 'Mantenimiento · ' || pg_temp.nombre_mes(per)
                        else concept end
   where id = p_payment;
end $$;

-- Pasar un cobro viejo, si todavía existe.
create or replace function pg_temp.pasar(p_charge uuid, p_factura uuid)
returns void
language plpgsql as $$
begin
  if exists (select 1 from maintenance_charges where id = p_charge) then
    perform pasar_cobro_de_mantenimiento(p_charge, p_factura, null);
  end if;
end $$;


-- ---------------------------------------------------------------------
-- Los ocho cobros
-- ---------------------------------------------------------------------
do $$
declare
  homeapp  uuid := (select project_id from payments where id = '71c60eaf-0967-44c8-99ba-8276ec187939');
  lowfrost uuid := (select project_id from maintenance_charges where id = '11e68474-c2b9-4ce6-a0ff-37874c4f1fcb');
  f uuid;
begin
  -- HoMeApp (día 1): sin facturas de mantenimiento todavía.
  if homeapp is not null then
    f := pg_temp.factura_del_mes(homeapp, '2026-09-01', '2026-10-01', '2026-10-01');
    perform pg_temp.imputar('71c60eaf-0967-44c8-99ba-8276ec187939', f, null);
    f := pg_temp.factura_del_mes(homeapp, '2026-10-01', '2026-11-01', '2026-11-01');
    perform pg_temp.pasar('3e78f478-09e0-41df-9a97-541407620364', f);
    f := pg_temp.factura_del_mes(homeapp, '2026-11-01', '2026-12-01', '2026-12-01');
    perform pg_temp.imputar('1867a0bb-6b8a-4370-ba3e-f81ebc95cdb5', f, null);
  end if;

  -- LowFrost (día 2): tampoco tiene facturas.
  if lowfrost is not null then
    f := pg_temp.factura_del_mes(lowfrost, '2026-09-01', '2026-10-02', '2026-10-02');
    perform pg_temp.pasar('11e68474-c2b9-4ce6-a0ff-37874c4f1fcb', f);
    f := pg_temp.factura_del_mes(lowfrost, '2026-10-01', '2026-11-02', '2026-11-02');
    perform pg_temp.pasar('9063f615-7ceb-4854-b0e4-e35d55175a24', f);
  end if;

  -- Casa Fe: el del 9/12 (recibo N° 8) a noviembre.
  perform pg_temp.pasar('917f4688-b438-4ed1-ad1b-646e37535442',
                        '04dfb174-34ce-43fe-938e-39f3d083eb45');

  -- Miska: ARS 493.500 que saldan los USD 300 de noviembre.
  perform pg_temp.imputar('7ebc75e0-4528-4e81-b6b4-d0bf87d11798',
                          '60fe739d-3566-4603-b21b-c17a9d5a1aa0', 300);

  -- MALALA: lo del 6/11 (mantenimiento + feature) a octubre ($300.000).
  update payments
     set factura_id = '706a5841-510a-49d7-9859-1a04301a8883'
   where factura_id = '15cf73ca-419e-45d6-b985-c69ea53b3433'
     and paid_date = '2026-11-06';
  perform pg_temp.pasar('aba45b89-9e27-4693-8032-c2cbed9cda43',
                        '706a5841-510a-49d7-9859-1a04301a8883');
  -- Y el pago de noviembre recién registrado, si quedó en diciembre o suelto.
  update payments pay
     set factura_id = '15cf73ca-419e-45d6-b985-c69ea53b3433'
    from facturas oct
   where oct.id = '706a5841-510a-49d7-9859-1a04301a8883'
     and pay.project_id = oct.project_id
     and pay.paid_date >= '2026-12-01'
     and (pay.factura_id = '77f53d6e-d1f3-4464-b187-7bd6560eb20e'
          or (pay.factura_id is null and pay.concept ilike '%manten%'));
end $$;


-- ---------------------------------------------------------------------
-- El «último cobro» de cada plan, mirando cobros viejos y pagos del mes
-- ---------------------------------------------------------------------
update project_maintenance m
   set last_collected_date = greatest(
         (select max(c.charged_on) from maintenance_charges c where c.project_id = m.project_id),
         (select max(pay.paid_date) from payments pay
            join facturas f on f.id = pay.factura_id
           where pay.project_id = m.project_id and f.periodo is not null))
 where m.project_id in (select project_id from facturas where periodo is not null);


-- ---------------------------------------------------------------------
-- Verificación
-- ---------------------------------------------------------------------

-- 1. Cómo quedó cada mes de estos proyectos.
select p.name as proyecto,
       pg_temp.nombre_mes(f.periodo) as mes,
       f.numero,
       f.moneda::text || ' ' || f.importe as importe,
       coalesce(sum(case when pay.currency = f.moneda then pay.amount
                         else coalesce(pay.applied_amount, 0) end), 0) as cobrado,
       string_agg(to_char(pay.paid_date, 'DD/MM') || ' ' || pay.currency::text || ' ' ||
                    pay.amount || ' (' || pay.concept || ')',
                  ' + ' order by pay.paid_date) as pagos
  from facturas f
  join projects p on p.id = f.project_id
  left join payments pay on pay.factura_id = f.id
 where f.periodo is not null
   and p.name in ('Casa Fe Pilates', 'HoMeApp hotel mediterráneo', 'LowFrost - Sistema',
                  'MALALA', 'Miska Muska')
 group by p.name, f.periodo, f.numero, f.moneda, f.importe
 order by p.name, f.periodo;
