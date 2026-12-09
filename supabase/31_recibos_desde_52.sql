-- =====================================================================
-- PASO 31 — LA NUMERACIÓN DE RECIBOS ARRANCA EN 52
--
-- Un recibo N° 1 le dice al cliente que es el primero. El correlativo
-- sigue siendo propio y sin huecos hacia adelante: sólo se corre el
-- punto de partida.
--
-- Nunca baja: si ya hay recibos con número 52 o más, sigue desde el
-- último + 1. Los recibos ya emitidos conservan su número, porque el
-- cliente ya los tiene en la mano.
--
-- Requiere 22_recibos. Es idempotente.
-- =====================================================================

set search_path = public;

do $$
declare
  siguiente integer;
begin
  select greatest(52, coalesce(max(numero), 0) + 1) into siguiente from recibos;
  execute format('alter table recibos alter column numero restart with %s', siguiente);
end $$;


-- ---------------------------------------------------------------------
-- Verificación: `proximo_numero` es el que va a llevar el próximo recibo.
-- ---------------------------------------------------------------------
select
  (select count(*) from recibos)                     as recibos_emitidos,
  (select coalesce(max(numero), 0) from recibos)     as ultimo_numero,
  greatest(52, (select coalesce(max(numero), 0) + 1 from recibos)) as proximo_numero;
