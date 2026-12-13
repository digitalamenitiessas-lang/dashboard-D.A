-- =====================================================================
-- PASO 38 — La plata es siempre en pesos: se archiva «Caja USD»
--
-- Regla (lib/monedas.ts): los acuerdos pueden ser en dólares, pero todo
-- entra en pesos al dólar del día. «Caja USD» quedó en 0 con el paso 37 y
-- ya no recibe nada, así que se archiva: deja de ofrecerse al cargar cobros
-- y movimientos, y su historial (los dólares de MALALA de julio) queda.
--
-- Si la cuenta no está en 0, frena sin cambiar nada. Es idempotente.
-- =====================================================================

set search_path = public;

do $$
declare
  cuenta uuid;
  saldo  numeric;
begin
  select id into cuenta from accounts where name = 'Caja USD' and currency = 'USD';
  if cuenta is null then
    raise exception 'No encontré la cuenta «Caja USD».';
  end if;

  select coalesce((select sum(amount) from payments where account_id = cuenta and currency = 'USD'), 0)
       + coalesce((select sum(amount) from maintenance_charges where account_id = cuenta and currency = 'USD'), 0)
       + coalesce((select sum(amount_in)  from money_movements where to_account_id   = cuenta), 0)
       - coalesce((select sum(amount_out) from money_movements where from_account_id = cuenta), 0)
    into saldo;

  if saldo <> 0 then
    raise exception 'Caja USD da % y no 0: no se archiva.', saldo;
  end if;

  update accounts set archived = true where id = cuenta and not archived;
end $$;


-- Verificación: Caja USD archivada y ninguna cuenta activa en otra moneda.
select name as cuenta, currency as moneda, archived as archivada
  from accounts
 where currency <> 'ARS' or name = 'Caja USD'
 order by archived, name;
