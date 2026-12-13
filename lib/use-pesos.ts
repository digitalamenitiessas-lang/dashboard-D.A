'use client'

import { useCotizacion } from './cotizacion'
import { formatMoney } from './format'
import { isEmptyMoney, type MoneyByCurrency } from './money'
import { formatPesos } from './monedas'

/**
 * Los totales de pantalla en un solo número en pesos (lib/monedas.ts): lo
 * pactado en dólares se pasa al dólar BNA venta de hoy, que es a lo que lo
 * pagaría el cliente. El hint `enDolares` dice cuánto de ese total eran
 * dólares, para que la conversión nunca quede escondida.
 */
export function usePesos() {
  const dolar = useCotizacion()?.venta ?? null

  /** Un total en pesos, o «—» si no hay nada. */
  const dinero = (m: MoneyByCurrency) =>
    isEmptyMoney(m) ? '—' : formatPesos(m, dolar)

  /** « · incluye USD 300 al dólar de hoy ($1.645)», si el total tiene dólares. */
  const enDolares = (m: MoneyByCurrency) =>
    m.USD
      ? ` · incluye ${formatMoney(m.USD, 'USD')}${
          dolar ? ` al dólar de hoy (${formatMoney(dolar, 'ARS')})` : ''
        }`
      : ''

  return { dolar, dinero, enDolares }
}
