-- =====================================================================
-- PASO 36 — Que Caja dé lo mismo que la app de Personal Pay
--
-- Conciliación del 11/12/2026 (96e, 96f, 96g y captura de Personal Pay:
-- $2.691.279,57). Lo confirmado por el equipo:
--
--   1. Los dos cobros de mantenimiento del 6/11 sin cuenta (LowFrost y
--      MALALA, $150.000 cada uno) entraron a Personal pay.
--   2. El «pase de caja» del 11/9 de Banco pesos a Personal pay se cargó por
--      $1.000.000 y fue de $600.000, lo que le quedaba a la cuenta antes de
--      archivarla. Banco pesos estaba en −$400.000 por eso: queda en 0.
--   3. Personal Pay rinde intereses todos los días y nunca se cargaron. La
--      diferencia que queda se carga como un «Ajuste» de entrada con el
--      concepto «Rendimientos Personal Pay».
--
-- Todo va en un solo bloque: si algo no da lo esperado, no cambia nada y
-- el error dice qué encontró. Es idempotente.
-- =====================================================================

set search_path = public;

do $$
declare
  real_pp   numeric := 2691279.57;   -- saldo en la app de Personal Pay, 11/12 09:00
  pp        uuid;
  banco     uuid;
  saldo     numeric;
  saldo_bp  numeric;
  diferencia numeric;
begin
  select id into pp from accounts
   where name = 'Personal pay' and not archived and currency = 'ARS';
  if pp is null then
    raise exception 'No encontré una única cuenta activa en pesos llamada «Personal pay».';
  end if;
  select id into banco from accounts where name = 'Banco pesos' and archived;
  if banco is null then
    raise exception 'No encontré la cuenta archivada «Banco pesos».';
  end if;

  -- 1. Los dos cobros sin cuenta.
  update payments pay
     set account_id = pp
    from projects p
   where p.id = pay.project_id
     and pay.account_id is null
     and pay.paid_date = '2026-11-06'
     and pay.amount = 150000
     and pay.currency = 'ARS'
     and p.name in ('LowFrost - Sistema', 'MALALA');

  -- 2. El pase de caja: $600.000 de los dos lados.
  update money_movements
     set amount_out = 600000, amount_in = 600000
   where from_account_id = banco
     and to_account_id = pp
     and moved_on = '2026-09-11'
     and concept = 'pase de caja'
     and amount_out = 1000000;

  -- Banco pesos tiene que haber quedado en 0.
  select coalesce((select sum(amount) from payments where account_id = banco and currency = 'ARS'), 0)
       + coalesce((select sum(amount) from maintenance_charges where account_id = banco and currency = 'ARS'), 0)
       + coalesce((select sum(amount_in)  from money_movements where to_account_id   = banco), 0)
       - coalesce((select sum(amount_out) from money_movements where from_account_id = banco), 0)
    into saldo_bp;
  if saldo_bp <> 0 then
    raise exception 'Banco pesos quedaría en % y no en 0: no se cambia nada.', saldo_bp;
  end if;

  -- 3. Los rendimientos, si todavía no se cargaron.
  if not exists (select 1 from money_movements
                  where to_account_id = pp and category = 'Ajuste'
                    and concept = 'Rendimientos Personal Pay') then
    select coalesce((select sum(amount) from payments where account_id = pp and currency = 'ARS'), 0)
         + coalesce((select sum(amount) from maintenance_charges where account_id = pp and currency = 'ARS'), 0)
         + coalesce((select sum(amount_in)  from money_movements where to_account_id   = pp), 0)
         - coalesce((select sum(amount_out) from money_movements where from_account_id = pp), 0)
      into saldo;
    diferencia := real_pp - saldo;

    -- Lo esperado son unos $282.000. Si da negativo o algo fuera de escala,
    -- hay otra cosa mal cargada y un ajuste la taparía: mejor frenar.
    if diferencia <= 0 or diferencia > 400000 then
      raise exception 'Personal pay da % en Caja y % en la app: la diferencia (%) no parece sólo rendimientos. No se cambia nada.',
        saldo, real_pp, diferencia;
    end if;

    insert into money_movements (moved_on, category, concept, to_account_id, amount_in, notes)
    values (current_date, 'Ajuste', 'Rendimientos Personal Pay', pp, diferencia,
            'Intereses acumulados hasta el 11/12/2026 que nunca se cargaron. Iguala Caja con la app de Personal Pay ($2.691.279,57).');
  end if;
end $$;


-- ---------------------------------------------------------------------
-- Verificación: Personal pay tiene que dar 2.691.279,57 y Banco pesos 0.
-- ---------------------------------------------------------------------
select a.name as cuenta,
       a.currency::text as moneda,
       coalesce((select sum(amount) from payments where account_id = a.id and currency = a.currency), 0)
     + coalesce((select sum(amount) from maintenance_charges where account_id = a.id and currency = a.currency), 0)
     + coalesce((select sum(amount_in)  from money_movements where to_account_id   = a.id), 0)
     - coalesce((select sum(amount_out) from money_movements where from_account_id = a.id), 0) as saldo,
       (select amount_in from money_movements
         where to_account_id = a.id and concept = 'Rendimientos Personal Pay') as rendimientos_cargados,
       (select count(*) from payments where account_id is null) as cobros_sin_cuenta
  from accounts a
 where a.name in ('Personal pay', 'Banco pesos');
