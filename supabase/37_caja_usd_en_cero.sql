-- =====================================================================
-- PASO 37 — Caja USD en 0
--
-- La cuenta «Caja USD» daba USD 56: lo que sobró de los dos pagos en
-- dólares de MALALA (julio, 1.250 + 625) después de USD 419 en gastos y
-- USD 1.400 a Inversión. El equipo no sabe a qué corresponden ni los tiene
-- (11/12/2026), así que se cargan como un «Ajuste» de salida. No se borra
-- nada del historial.
--
-- Si el saldo ya no es 56, frena sin cambiar nada. Es idempotente.
-- =====================================================================

set search_path = public;

do $$
declare
  cuenta uuid;
  saldo  numeric;
begin
  select id into cuenta from accounts
   where name = 'Caja USD' and currency = 'USD' and not archived;
  if cuenta is null then
    raise exception 'No encontré una única cuenta activa en dólares llamada «Caja USD».';
  end if;

  if exists (select 1 from money_movements
              where from_account_id = cuenta and category = 'Ajuste'
                and concept = 'Saldo sin identificar') then
    return;  -- ya se cargó
  end if;

  select coalesce((select sum(amount) from payments where account_id = cuenta and currency = 'USD'), 0)
       + coalesce((select sum(amount) from maintenance_charges where account_id = cuenta and currency = 'USD'), 0)
       + coalesce((select sum(amount_in)  from money_movements where to_account_id   = cuenta), 0)
       - coalesce((select sum(amount_out) from money_movements where from_account_id = cuenta), 0)
    into saldo;

  if saldo <> 56 then
    raise exception 'Caja USD da % y no 56: no se cambia nada.', saldo;
  end if;

  insert into money_movements (moved_on, category, concept, from_account_id, amount_out, notes)
  values (current_date, 'Ajuste', 'Saldo sin identificar', cuenta, 56,
          'Sobrante de los pagos en dólares de MALALA que nadie sabe a qué corresponde. Se lleva la cuenta a 0 (11/12/2026).');
end $$;


-- Verificación: Caja USD tiene que dar 0.
select a.name as cuenta,
       coalesce((select sum(amount) from payments where account_id = a.id and currency = a.currency), 0)
     + coalesce((select sum(amount) from maintenance_charges where account_id = a.id and currency = a.currency), 0)
     + coalesce((select sum(amount_in)  from money_movements where to_account_id   = a.id), 0)
     - coalesce((select sum(amount_out) from money_movements where from_account_id = a.id), 0) as saldo
  from accounts a
 where a.name = 'Caja USD';
