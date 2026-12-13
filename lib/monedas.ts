import { formatMoney } from './format'
import type { MoneyByCurrency } from './money'
import type { Currency } from './types'

/**
 * Cómo maneja la empresa las dos monedas.
 *
 * Los ACUERDOS (cotización de un proyecto, plan de mantenimiento, factura)
 * pueden ser en dólares o en pesos, como se haya pactado. La PLATA (cobros,
 * Caja, gastos, cuentas) es siempre en pesos: todo entra en pesos, al dólar
 * del día del pago. Lo que une las dos cosas es la cotización que se guarda
 * en cada cobro (lo que entró en pesos y cuánto saldó del acuerdo).
 *
 * Lo viejo que entró en dólares queda como está: es lo que pasó.
 */
export const MONEDA_DE_LA_PLATA: Currency = 'ARS'

/** Las monedas en que se puede pactar un acuerdo. */
export const MONEDAS_DE_ACUERDO: Currency[] = ['USD', 'ARS']

const NOMBRES: Record<Currency, string> = {
  ARS: 'pesos',
  USD: 'dólares',
  EUR: 'euros',
}

export function nombreMoneda(c: Currency): string {
  return NOMBRES[c]
}

/**
 * Un total en varias monedas, pasado a pesos al dólar de hoy. Los euros no
 * se convierten (no hay cotización): si aparecieran, `sinConvertir` lo dice.
 */
export function aPesos(
  m: MoneyByCurrency,
  dolar: number | null,
): { pesos: number; dolares: number; sinConvertir: boolean } {
  const dolares = m.USD ?? 0
  const sinDolar = dolares !== 0 && !dolar
  return {
    pesos: (m.ARS ?? 0) + (dolar ? dolares * dolar : 0),
    dolares,
    sinConvertir: sinDolar || (m.EUR ?? 0) !== 0,
  }
}

/** «$ 2.500.000», o «$ 2.500.000 + USD 300» si no hay dólar para convertir. */
export function formatPesos(m: MoneyByCurrency, dolar: number | null): string {
  const { pesos, dolares } = aPesos(m, dolar)
  if (dolar || dolares === 0) return formatMoney(Math.round(pesos), 'ARS')
  return `${formatMoney(m.ARS ?? 0, 'ARS')} + ${formatMoney(dolares, 'USD')}`
}
