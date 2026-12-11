-- =====================================================================
-- PASO 35 — Hoy no hay gastos fijos
--
-- Confirmado por el equipo (11/12/2026): la empresa no tiene ningún gasto
-- fijo. De los cinco cargados (96d):
--
--   - Open router (USD 317,77), Web service Amazon (USD 93,24) y un
--     «Sueldo Joaquín González» repetido: nunca tuvieron un pago. Se borran.
--   - «Sueldo Joaquín González» con pagos de noviembre y diciembre: Joaquín
--     ya no cobra. Se le da de baja al 1/12: diciembre (ya pagado) es su último
--     período y desde hoy no figura como vigente ni pide nada.
--     No se puede borrar: sus pagos son gastos que salieron de verdad y
--     tienen que seguir en Caja.
--   - «Sueldo Joaquín González septiembre» ya estaba de baja. Queda igual.
--
-- Los pagos en Caja no se tocan. Es idempotente.
-- =====================================================================

set search_path = public;

-- Sólo se borra lo que no tiene ningún pago: si alguien le cargó uno
-- mientras tanto, el plan queda y se ve en la verificación.
delete from fixed_expenses fe
 where fe.id in ('1c6c84c2-dcec-4c0e-82ad-2ece58e39daa',   -- Open router
                 '12980187-30e6-4c58-bf9a-1163335487fa',   -- Web service Amazon
                 '909a63b0-41a2-4f5b-a93c-eed6fbaeedc6')   -- Sueldo repetido
   and not exists (select 1 from money_movements mm where mm.fixed_expense_id = fe.id);

update fixed_expenses
   set ended_on = '2026-12-01'
 where id = '82857f73-e3b8-453a-b6d4-61b991dbaba1'
   and ended_on is null;


-- ---------------------------------------------------------------------
-- Verificación: tienen que quedar dos, los dos con «hasta», y
-- vigentes_hoy tiene que dar 0.
-- ---------------------------------------------------------------------
select fe.concept as concepto,
       fe.currency::text || ' ' || fe.amount as monto,
       fe.started_on as desde,
       fe.ended_on as hasta,
       (select count(*) from money_movements mm where mm.fixed_expense_id = fe.id) as pagos,
       (select count(*) from fixed_expenses
         where ended_on is null or ended_on >= current_date) as vigentes_hoy
  from fixed_expenses fe
 order by fe.started_on;
