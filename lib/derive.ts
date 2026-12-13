import { estadoFactura, saldoFactura } from './facturas'
import { daysUntil, todayIso } from './format'
import {
  diasPublicada,
  faltanNumeros,
  lugaresDeSemana,
  lunesDe,
  sumarDias,
  type Pieza,
} from './contenido/datos'
import {
  formatMoneyByCurrency,
  mergeMoney,
  sumByCurrency,
  type MoneyByCurrency,
} from './money'
import type {
  Currency,
  Factura,
  Maintenance,
  MaintenanceCharge,
  MaintenanceFrequency,
  Note,
  Payment,
  Project,
  Seguimiento,
  SeguimientoEstado,
  Task,
  Ticket,
  TicketStatus,
} from './types'

export interface ProjectFinance {
  /** The project's own currency; quoted/collected/pending are expressed in it. */
  currency: Currency
  quoted: number
  /** Payments cobrados in the project's currency — what `pending` discounts. */
  collected: number
  pending: number
  quotedByCurrency: MoneyByCurrency
  /** Payments cobrados del desarrollo, every currency. */
  paidByCurrency: MoneyByCurrency
  /**
   * Recurring maintenance fees actually collected, every currency: los cobros
   * viejos de `maintenance_charges` más los pagos imputados a la factura de
   * un mes (paso 32).
   */
  maintenanceByCurrency: MoneyByCurrency
  /** Total money in: payments plus maintenance. */
  collectedByCurrency: MoneyByCurrency
  /**
   * Lo que falta cobrar de ESTE proyecto, con el piso en cero puesto acá y no
   * sobre el agregado. Para el pendiente de varios proyectos se suman estos
   * buckets: si el piso se aplicara recién al final, un proyecto cobrado de
   * más taparía la deuda de otro de la misma moneda.
   */
  pendingByCurrency: MoneyByCurrency
  /** Lo cobrado por encima de lo cotizado. Se muestra aparte, no se compensa. */
  overpaidByCurrency: MoneyByCurrency
  /**
   * Cobros que entraron en otra moneda y no dicen a cuánto de lo cotizado
   * equivalen, así que no descuentan nada. La pantalla los muestra en vez de
   * dejar la deuda alta sin explicación.
   */
  sinEquivalente: Payment[]
}

/**
 * `facturas` es obligatorio a propósito: sin ellas no hay forma de saber qué
 * pagos son del mantenimiento, y contarlos contra lo cotizado del desarrollo
 * era justamente el error (paso 32).
 */
export function projectFinance(
  project: Project,
  payments: Payment[],
  maintenanceCharges: MaintenanceCharge[],
  facturas: Factura[],
): ProjectFinance {
  // Every stored payment is money already received. Los imputados a la
  // factura de un mes de mantenimiento no son del desarrollo: van aparte.
  const propios = payments.filter((p) => p.projectId === project.id)
  const paid = propios.filter((p) => !esPagoDeMantenimiento(p, facturas))
  const deMantenimiento = propios.filter((p) =>
    esPagoDeMantenimiento(p, facturas),
  )

  /**
   * Lo cobrado que descuenta de lo cotizado.
   *
   * Un cobro en la moneda del proyecto descuenta su propio importe. Uno en
   * otra moneda descuenta lo que diga `appliedAmount`, que está en la moneda
   * del proyecto — es el caso real de la empresa: se cotiza en dólares y el
   * cliente paga en pesos al cambio del día.
   *
   * Antes, un cobro en otra moneda simplemente se filtraba y no descontaba
   * nada. El comentario decía que se «surfaceaba aparte» y no se surfaceaba
   * en ninguna parte: la deuda del proyecto no bajaba y nadie se enteraba.
   * Ahora, si falta el equivalente, el cobro sigue sin descontar —no hay
   * cotización que inventar— pero queda contado en `sinEquivalente` para que
   * la pantalla lo pueda decir.
   */
  const collected = paid.reduce((sum, p) => {
    if (p.currency === project.currency) return sum + p.amount
    return sum + (p.appliedAmount ?? 0)
  }, 0)

  /** Cobros en otra moneda a los que nadie les cargó el equivalente. */
  const sinEquivalente = paid.filter(
    (p) => p.currency !== project.currency && p.appliedAmount === null,
  )

  const paidByCurrency = sumByCurrency(paid)
  const maintenanceByCurrency = mergeMoney(
    sumByCurrency(maintenanceCharges.filter((c) => c.projectId === project.id)),
    sumByCurrency(deMantenimiento),
  )

  const balance = project.quotedAmount - collected

  return {
    currency: project.currency,
    quoted: project.quotedAmount,
    collected,
    pending: Math.max(balance, 0),
    quotedByCurrency: { [project.currency]: project.quotedAmount },
    paidByCurrency,
    maintenanceByCurrency,
    collectedByCurrency: mergeMoney(paidByCurrency, maintenanceByCurrency),
    pendingByCurrency: { [project.currency]: Math.max(balance, 0) },
    overpaidByCurrency: { [project.currency]: Math.max(-balance, 0) },
    sinEquivalente,
  }
}

export const frequencyMonths: Record<MaintenanceFrequency, number> = {
  Mensual: 1,
  Trimestral: 3,
  Semestral: 6,
  Anual: 12,
}

/**
 * Maintenance fee normalized to a monthly figure, for MRR-style totals.
 * Expressed in `project.maintenance.currency` — bucket before adding it up.
 */
export function monthlyMaintenanceValue(project: Project): number {
  const m = project.maintenance
  // `active` ahora se deriva de `status` en la base, así que no pueden
  // discrepar: preguntar por los dos sería preguntar dos veces lo mismo.
  if (m.status !== 'Activo') return 0
  return m.amount / frequencyMonths[m.frequency]
}

/** Infrastructure spend normalized to a monthly figure, bucketed by currency. */
export function monthlyInfraCost(project: Project): MoneyByCurrency {
  return sumByCurrency(
    project.infrastructure.costs.map((c) => ({
      amount: c.amount / frequencyMonths[c.frequency],
      currency: c.currency,
    })),
  )
}

/**
 * Tope duro de vencimientos a enumerar: 600 períodos son 50 años de plan
 * mensual. Está para que un `start_date` de 1990 cargado de más no ponga a
 * la pantalla a contar cuotas hasta el fin de los tiempos.
 */
const MAX_PERIODS = 600

/** Fecha local a ISO (yyyy-mm-dd), sin pasar por UTC y correrse un día. */
function toIso(date: Date): string {
  const y = date.getFullYear()
  const mo = String(date.getMonth() + 1).padStart(2, '0')
  const da = String(date.getDate()).padStart(2, '0')
  return `${y}-${mo}-${da}`
}

/**
 * El último día de la ventana de cobro del período que arranca en `desde`.
 *
 * Con `dueDayTo` en null la ventana es de un solo día y esto devuelve el
 * mismo día: el comportamiento de siempre, que es lo que tienen todos los
 * planes hasta que alguien les cargue el último día.
 */
export function cierreDeVentana(m: Maintenance, desde: string): string {
  const hasta = m.dueDayTo
  if (hasta === null) return desde
  const d = new Date(desde + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return desde
  // Igual que el arranque: tope 28 y nunca antes de abrir.
  const dia = Math.max(m.dueDay, Math.min(hasta, 28))
  return toIso(new Date(d.getFullYear(), d.getMonth(), dia))
}

/** Cómo se lee la ventana de cobro: «día 5» o «del 1 al 10». */
export function describirVentana(m: Maintenance): string {
  if (m.dueDayTo === null || m.dueDayTo === m.dueDay) return `día ${m.dueDay}`
  return `del ${m.dueDay} al ${m.dueDayTo}`
}

/**
 * Serie de vencimientos del plan a partir del ancla, del más viejo al más
 * nuevo. El ancla es el arranque del servicio, no un cobro: el primer
 * vencimiento cae un período después, porque se factura el período cumplido.
 *
 * `past` son los vencimientos que ya cayeron y `next` el primero que todavía
 * no: la comparación va por día calendario contra la medianoche local (vía
 * `daysUntil`), así un vencimiento de HOY sigue siendo el próximo a cobrar y
 * no se saltea al período siguiente apenas pasan las 00:00.
 */
function dueDateSeries(
  m: Maintenance,
  anchor: string,
  today: Date,
): { past: string[]; next: string | null } {
  const step = frequencyMonths[m.frequency]
  const anchorDate = new Date(anchor + 'T00:00:00')
  if (Number.isNaN(anchorDate.getTime())) return { past: [], next: null }
  const anchorDay = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate(),
  )
  // Los días 29, 30 y 31 no existen todos los meses: se recortan a 28 para
  // que la serie no se vaya corriendo sola de mes en mes.
  const cursor = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    Math.max(1, Math.min(m.dueDay, 28)),
  )
  // El vencimiento del mes del ancla ya está cubierto por el ancla misma.
  let guard = 0
  while (cursor <= anchorDay && guard < 12) {
    cursor.setMonth(cursor.getMonth() + step)
    guard++
  }

  const past: string[] = []
  let next: string | null = null
  for (let i = 0; i < MAX_PERIODS; i++) {
    const iso = toIso(cursor)
    // Un período está vencido cuando cerró su VENTANA, no cuando pasó el día
    // en que se puede empezar a cobrar. Con la ventana del 1 al 10, el día 2
    // el período todavía está abierto: mostrarlo como mora sería inventar una
    // deuda que no existe, nueve días de cada mes.
    if ((daysUntil(cierreDeVentana(m, iso), today) ?? 0) >= 0) {
      next = iso
      break
    }
    past.push(iso)
    cursor.setMonth(cursor.getMonth() + step)
  }
  // Si se agotó el tope, igual devolvemos algo como próximo vencimiento.
  if (next === null) next = toIso(cursor)

  return { past, next }
}

/**
 * Vencimiento del ciclo en curso como ISO (yyyy-mm-dd), o null si el plan no
 * está activo. Un vencimiento de hoy cuenta como el que viene, no como uno
 * que ya pasó.
 *
 * Ojo: esta función no sabe nada de cobros, así que no puede decir si los
 * períodos anteriores quedaron impagos. Para la mora usá
 * `maintenancePeriods()`, que mira los `MaintenanceCharge` de verdad.
 */
export function nextMaintenanceCharge(
  project: Project,
  today = new Date(),
): string | null {
  const m = project.maintenance
  if (m.status !== 'Activo') return null
  const anchor = m.lastCollectedDate ?? m.startDate ?? m.implementationDate
  if (!anchor) return null
  return dueDateSeries(m, anchor, today).next
}

export interface MaintenancePeriods {
  /** Qué hay que cobrar: el impago más viejo si hay mora, si no el que viene. */
  next: string | null
  /** Vencimientos ya caídos sin ningún cobro que los tape, del más viejo al más nuevo. */
  overdue: string[]
  /** Lo adeudado por esos períodos, en la moneda del plan. */
  overdueTotal: MoneyByCurrency
}

/**
 * Todos los vencimientos del plan desde el arranque hasta hoy, y cuáles
 * quedaron sin cobrar.
 *
 * El ancla es cuándo arrancó el servicio, no el último cobro:
 * `lastCollectedDate` es estado derivado (es MAX(charged_on)), así que
 * usarlo de ancla haría que cada cobro nuevo borre los períodos impagos
 * anteriores y la mora se cure sola sin que nadie pague nada. Queda como
 * último recurso, cuando no hay ni inicio ni implementación ni cobros de
 * dónde agarrarse.
 *
 * Criterio de cobertura: cada vencimiento abre un período que va desde su
 * fecha (inclusive) hasta el vencimiento siguiente (exclusive), y un cobro
 * tapa el período en el que cae. Un cobro anterior al primer vencimiento —
 * un adelanto, o el cobro del día de la implementación — se imputa al primer
 * período. Dos cobros dentro del mismo período tapan uno solo: el otro sigue
 * contando como impago, que es justamente lo que hay que ver.
 *
 * La otra forma de tapar un período, y la que se usa de verdad: que la
 * factura de ese mes (`Factura.periodo`) esté cancelada. El mantenimiento se
 * cobra desde /cobros imputado a su factura —es lo que genera el recibo— y
 * sin esto un mes cobrado así seguía figurando como lo que había que cobrar.
 * `facturas` y `payments` son obligatorios por lo mismo que `AlertInput`:
 * olvidarlos marcaría como impago todo mes cobrado por factura.
 */
export function maintenancePeriods(
  project: Project,
  charges: MaintenanceCharge[],
  facturas: Factura[],
  payments: Payment[],
  today = new Date(),
): MaintenancePeriods {
  const empty: MaintenancePeriods = { next: null, overdue: [], overdueTotal: {} }
  const m = project.maintenance
  if (m.status !== 'Activo') return empty

  const own = charges.filter((c) => c.projectId === project.id)
  const earliestCharge = own.reduce<string | null>(
    (min, c) => (min === null || c.chargedOn < min ? c.chargedOn : min),
    null,
  )
  const anchor =
    m.startDate ?? m.implementationDate ?? earliestCharge ?? m.lastCollectedDate
  if (!anchor) return empty

  const { past, next } = dueDateSeries(m, anchor, today)
  const boundaries = next ? [...past, next] : past

  const covered = tapadosPorCobros(own, boundaries)

  const cancelados = new Set(
    facturas
      .filter(
        (f) =>
          f.projectId === project.id &&
          f.periodo !== null &&
          estadoFactura(f, payments) === 'Cancelada',
      )
      .map((f) => f.periodo),
  )
  boundaries.forEach((due, i) => {
    if (cancelados.has(periodoDeVencimiento(m, due))) covered.add(i)
  })

  const overdue = past.filter((_, i) => !covered.has(i))
  const overdueTotal: MoneyByCurrency =
    overdue.length > 0 ? { [m.currency]: overdue.length * m.amount } : {}

  // Si el período en curso ya está pago —se cobró el 2 y la ventana cierra
  // el 10—, lo que viene es el siguiente. Si no, la pantalla seguía pidiendo
  // cobrar un mes ya cobrado hasta que se cerraba la ventana.
  let proximo = next
  if (proximo && covered.has(boundaries.length - 1)) {
    const step = frequencyMonths[m.frequency]
    const dia = Math.max(1, Math.min(m.dueDay, 28))
    proximo = moverMeses(proximo, step, dia)
    for (
      let i = 0;
      i < 24 && cancelados.has(periodoDeVencimiento(m, proximo));
      i++
    ) {
      proximo = moverMeses(proximo, step, dia)
    }
  }

  return { next: overdue[0] ?? proximo, overdue, overdueTotal }
}

/**
 * Qué vencimientos (por índice en `boundaries`) tapan los cobros del botón
 * Cobrar de /mantenimientos. El criterio está explicado arriba, en
 * `maintenancePeriods()`.
 */
function tapadosPorCobros(
  own: MaintenanceCharge[],
  boundaries: string[],
): Set<number> {
  const covered = new Set<number>()
  for (const charge of own) {
    let index = -1
    for (let i = 0; i < boundaries.length; i++) {
      if (charge.chargedOn >= boundaries[i]) index = i
      else break
    }
    covered.add(index < 0 ? 0 : index)
  }
  return covered
}

/** Corre un ISO `meses` para adelante (o atrás), en el día `dia`. */
function moverMeses(iso: string, meses: number, dia: number): string {
  const d = new Date(iso + 'T00:00:00')
  return toIso(new Date(d.getFullYear(), d.getMonth() + meses, dia))
}

/**
 * El mes que paga un vencimiento, como su día 1. Se cobra mes vencido: lo
 * que vence el 1/11 es octubre. En un plan trimestral, el primer mes del
 * trimestre que se cierra.
 */
export function periodoDeVencimiento(m: Maintenance, due: string): string {
  return moverMeses(due, -frequencyMonths[m.frequency], 1)
}

/** «octubre 2026», para el concepto de la factura. */
export function nombreDelPeriodo(periodo: string): string {
  const d = new Date(periodo + 'T00:00:00')
  return d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
}

export interface FacturaDeMantenimiento {
  /** El mes que paga, día 1. */
  periodo: string
  /** Cuándo se empieza a cobrar: es la fecha de la factura. */
  emitidaOn: string
  /** El cierre de la ventana de cobro. */
  venceOn: string
}

/**
 * Las facturas de mantenimiento que este plan debería tener y todavía no.
 *
 * Recorre los meses en orden y crea la de un mes cuando:
 *   - abrió su ventana de cobro (el 1/11 aparece la de octubre aunque nadie
 *     haya pagado septiembre: la deuda tiene que estar a la vista), o
 *   - la del mes anterior ya está cancelada. Es el pedido tal cual: «una vez
 *     cobrado el mes, que se cree la del próximo a cobrar».
 * Se frena en el primero que no cumple ninguna de las dos.
 *
 * Con las facturas cargadas a mano antes del paso 27 hay que tener cuidado,
 * porque no dicen de qué mes son:
 *   - si el plan ya tiene alguna marcada, se arranca desde la más vieja de
 *     ésas, nunca antes: lo de atrás se facturó a mano;
 *   - si no tiene ninguna marcada pero hay facturas del cliente que tienen
 *     toda la pinta de ser de este plan (mismo importe y moneda desde el
 *     arranque), no se genera nada hasta que alguien las marque. Duplicar un
 *     mes es peor que esperar a que lo marquen.
 *
 * Un mes que ya tapó un cobro del botón Cobrar de /mantenimientos tampoco
 * lleva factura: está pago, y una factura nueva lo haría figurar adeudado.
 */
export function facturasDeMantenimientoQueFaltan(
  project: Project,
  charges: MaintenanceCharge[],
  facturas: Factura[],
  payments: Payment[],
  today = new Date(),
): FacturaDeMantenimiento[] {
  const m = project.maintenance
  if (m.status !== 'Activo' || m.amount <= 0) return []
  const anchor = m.startDate ?? m.implementationDate
  if (!anchor) return []

  const marcadas = new Map<string, Factura>()
  for (const f of facturas) {
    if (f.projectId === project.id && f.periodo) marcadas.set(f.periodo, f)
  }
  if (marcadas.size === 0) {
    const sinMarcar = facturas.some(
      (f) =>
        f.periodo === null &&
        f.clienteId === project.clientId &&
        (f.projectId === project.id || f.projectId === null) &&
        f.emitidaOn >= anchor &&
        f.moneda === m.currency &&
        f.importe === m.amount,
    )
    if (sinMarcar) return []
  }
  const desde =
    marcadas.size > 0 ? [...marcadas.keys()].sort()[0] : null

  const { past, next } = dueDateSeries(m, anchor, today)
  const vencimientos = next ? [...past, next] : past
  if (vencimientos.length === 0) return []
  const step = frequencyMonths[m.frequency]
  const dia = Math.max(1, Math.min(m.dueDay, 28))
  const pagosPorCobros = tapadosPorCobros(
    charges.filter((c) => c.projectId === project.id),
    vencimientos,
  )

  const faltan: FacturaDeMantenimiento[] = []
  let anteriorCancelada = false
  // Los vencimientos ya caídos, el que está en curso y, detrás, los que
  // vengan mientras se sigan cancelando. El tope es por las dudas: nadie
  // paga dos años por adelantado.
  for (let i = 0; i < vencimientos.length + 24; i++) {
    const due =
      vencimientos[i] ??
      moverMeses(vencimientos[vencimientos.length - 1], (i - vencimientos.length + 1) * step, dia)
    const periodo = periodoDeVencimiento(m, due)
    if (desde && periodo < desde) continue

    const existente = marcadas.get(periodo)
    if (existente) {
      anteriorCancelada = estadoFactura(existente, payments) === 'Cancelada'
      continue
    }
    if (pagosPorCobros.has(i)) {
      anteriorCancelada = true
      continue
    }

    const abrio = (daysUntil(due, today) ?? 1) <= 0
    if (!abrio && !anteriorCancelada) break

    faltan.push({ periodo, emitidaOn: due, venceOn: cierreDeVentana(m, due) })
    // Una recién creada no está cancelada: el mes siguiente espera a que se
    // cobre ésta o a que abra su propia ventana.
    anteriorCancelada = false
  }
  return faltan
}

// ---------------------------------------------------------------------
// Cobrar mantenimiento: qué meses se pueden elegir
// ---------------------------------------------------------------------

export type EstadoDelMes = 'cobrado' | 'adeudado' | 'por-cobrar'

export interface MesDeMantenimiento {
  /** El mes que paga, día 1. */
  periodo: string
  /** Fecha y vencimiento que lleva su factura si hay que crearla. */
  emitidaOn: string
  venceOn: string
  /** La factura de ese mes, si ya existe. */
  factura: Factura | null
  estado: EstadoDelMes
  /** Lo que falta cobrar del mes, en `moneda`. */
  saldo: number
  moneda: Currency
}

/** La serie de vencimientos del plan, con el mismo ancla que la mora. */
function serieDelPlan(
  project: Project,
  charges: MaintenanceCharge[],
  today: Date,
): string[] {
  const m = project.maintenance
  const own = charges.filter((c) => c.projectId === project.id)
  const earliest = own.reduce<string | null>(
    (min, c) => (min === null || c.chargedOn < min ? c.chargedOn : min),
    null,
  )
  const anchor =
    m.startDate ?? m.implementationDate ?? earliest ?? m.lastCollectedDate
  if (!anchor) return []
  const { past, next } = dueDateSeries(m, anchor, today)
  if (!next) return past
  // Dos meses por delante, por si alguien paga por adelantado.
  const step = frequencyMonths[m.frequency]
  const dia = Math.max(1, Math.min(m.dueDay, 28))
  return [...past, next, moverMeses(next, step, dia), moverMeses(next, 2 * step, dia)]
}

/**
 * Los meses del plan, del más viejo al más nuevo, con su factura y si ya
 * están cobrados. Es lo que ofrece el formulario «Cobrar mantenimiento».
 *
 * Un mes está cobrado si su factura está cancelada o si lo tapa un cobro
 * viejo del botón Cobrar (`maintenance_charges`). Las facturas abiertas de
 * meses que quedaran fuera de la serie también entran: son deuda igual.
 */
export function mesesDeMantenimiento(
  project: Project,
  charges: MaintenanceCharge[],
  facturas: Factura[],
  payments: Payment[],
  today = new Date(),
): MesDeMantenimiento[] {
  const m = project.maintenance
  const serie = serieDelPlan(project, charges, today)
  const pasados = new Set(
    serie.filter((due) => (daysUntil(cierreDeVentana(m, due), today) ?? 0) < 0),
  )
  const tapados = tapadosPorCobros(
    charges.filter((c) => c.projectId === project.id),
    serie,
  )
  const propias = new Map<string, Factura>()
  for (const f of facturas) {
    if (f.projectId === project.id && f.periodo) propias.set(f.periodo, f)
  }

  const meses = new Map<string, MesDeMantenimiento>()
  serie.forEach((due, i) => {
    const periodo = periodoDeVencimiento(m, due)
    const factura = propias.get(periodo) ?? null
    const cancelada = factura
      ? estadoFactura(factura, payments) === 'Cancelada'
      : false
    const estado: EstadoDelMes =
      cancelada || tapados.has(i)
        ? 'cobrado'
        : pasados.has(due)
          ? 'adeudado'
          : 'por-cobrar'
    meses.set(periodo, {
      periodo,
      emitidaOn: factura?.emitidaOn ?? due,
      venceOn: factura?.venceOn ?? cierreDeVentana(m, due),
      factura,
      estado,
      saldo: factura ? saldoFactura(factura, payments) : m.amount,
      moneda: factura?.moneda ?? m.currency,
    })
  })

  for (const [periodo, factura] of propias) {
    if (meses.has(periodo)) continue
    if (estadoFactura(factura, payments) === 'Cancelada') continue
    meses.set(periodo, {
      periodo,
      emitidaOn: factura.emitidaOn,
      venceOn: factura.venceOn ?? factura.emitidaOn,
      factura,
      estado: 'adeudado',
      saldo: saldoFactura(factura, payments),
      moneda: factura.moneda,
    })
  }

  return [...meses.values()].sort((a, b) => a.periodo.localeCompare(b.periodo))
}

/** ¿Este pago es el cobro de un mes de mantenimiento? Lo dice su factura. */
export function esPagoDeMantenimiento(
  payment: Payment,
  facturas: Factura[],
): boolean {
  if (!payment.facturaId) return false
  return facturas.some((f) => f.id === payment.facturaId && f.periodo !== null)
}

/** El concepto suena a mantenimiento: «Mantenimiento», «Abono», «Cuota»… */
export function conceptoDeMantenimiento(concept: string): boolean {
  return /manten|abono|mensual|cuota/i.test(concept)
}

/**
 * Pagos de mantenimiento cargados a mano por «Agregar pago», sin factura:
 * la plata entró pero ningún mes figura cobrado y además descuentan del
 * pendiente del desarrollo. Es lo que «Para revisar» ofrece pasar a su mes.
 */
export function pagosSueltosDeMantenimiento(
  payments: Payment[],
  projects: Project[],
): Payment[] {
  const conPlan = new Set(
    projects.filter((p) => hasMaintenancePlan(p.maintenance)).map((p) => p.id),
  )
  return payments.filter(
    (p) =>
      p.facturaId === null &&
      p.projectId !== null &&
      conPlan.has(p.projectId) &&
      conceptoDeMantenimiento(p.concept),
  )
}

/**
 * El mes que tapa un cobro hecho en `fecha`, con el mismo criterio que la
 * mora: el período en el que cae. Sirve para proponer el mes al pasar un
 * cobro viejo o un pago suelto a su factura.
 */
export function periodoDelCobro(
  project: Project,
  charges: MaintenanceCharge[],
  fecha: string,
  today = new Date(),
): string | null {
  const serie = serieDelPlan(project, charges, today)
  if (serie.length === 0) return null
  let index = 0
  for (let i = 0; i < serie.length; i++) {
    if (fecha >= serie[i]) index = i
    else break
  }
  return periodoDeVencimiento(project.maintenance, serie[index])
}

// ---------------------------------------------------------------------
// Tickets
// ---------------------------------------------------------------------

/**
 * El estado de un ticket no se guarda: se lee de `resolvedAt`. Toda la app
 * pasa por acá, así que la regla vive en un solo lugar y no hay forma de
 * que una pantalla diga «Abierto» y otra «Resuelto» de la misma fila.
 */
export function ticketStatus(ticket: Ticket): TicketStatus {
  return ticket.resolvedAt === null ? 'Abierto' : 'Resuelto'
}

export function isTicketOpen(ticket: Ticket): boolean {
  return ticket.resolvedAt === null
}

/** Cuántos abiertos hay de cada grado. Las claves son los tres grados. */
export function openTicketsByGrade(tickets: Ticket[]): Record<1 | 2 | 3, number> {
  const count: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 }
  for (const t of tickets) if (isTicketOpen(t)) count[t.grade] += 1
  return count
}

/**
 * Días enteros que lleva abierto. Null si ya está resuelto.
 *
 * Se mide sobre el INSTANTE, no sobre los primeros diez caracteres de
 * `createdAt`. Esos diez caracteres son la fecha en UTC, y un ticket
 * cargado a las 22:00 de Buenos Aires ya cae en el día siguiente en UTC:
 * recién creado, se leería «1 día abierto» — y con el umbral en 0, un
 * grado 2 nacería casi a mitad de camino de su alerta. La resta de
 * instantes no tiene ese problema.
 */
export function ticketAge(ticket: Ticket, now = new Date()): number | null {
  if (!isTicketOpen(ticket)) return null
  const creado = new Date(ticket.createdAt)
  if (Number.isNaN(creado.getTime())) return null
  return Math.max(0, Math.floor((now.getTime() - creado.getTime()) / 86400000))
}

// ---------------------------------------------------------------------
// Seguimientos
// ---------------------------------------------------------------------

export interface ProspectoAgrupado {
  /** La clave normalizada con la que se agrupó. No se muestra. */
  key: string
  /** El nombre TAL COMO se escribió la última vez. Ver abajo. */
  prospecto: string
  /** Todos sus contactos, del más reciente al más viejo. */
  contactos: Seguimiento[]
  /** El más reciente: es el que define el estado del prospecto. */
  ultimo: Seguimiento
  estado: SeguimientoEstado
  /** Del último contacto. Null = no quedó fecha para retomar. */
  proximoContacto: string | null
}

/**
 * Junta los contactos por prospecto y deja cada grupo listo para mostrar.
 *
 * El estado del prospecto NO se guarda en ningún lado: sale del contacto
 * más reciente. Es la misma regla que en `fixed_expenses` y en `tickets` —
 * si se guardara aparte, alcanzaría con cargar una reunión y olvidarse de
 * actualizar el estado de arriba para que la pantalla dijera «esperamos
 * respuesta» sobre algo que se cerró la semana pasada.
 *
 * El nombre que se muestra es el de la ÚLTIMA vez que se escribió, no el de
 * la primera: si alguien lo cargó mal y después lo corrigió, la corrección
 * es la que gana. Como el agrupado va por `prospectoKey`, las dos grafías
 * caen igual en el mismo grupo y no se parte en dos.
 */
export function agruparSeguimientos(
  seguimientos: Seguimiento[],
): ProspectoAgrupado[] {
  const porKey = new Map<string, Seguimiento[]>()
  for (const s of seguimientos) {
    const lista = porKey.get(s.prospectoKey)
    if (lista) lista.push(s)
    else porKey.set(s.prospectoKey, [s])
  }

  const grupos: ProspectoAgrupado[] = []
  for (const [key, lista] of porKey) {
    const contactos = [...lista].sort((a, b) => {
      const porFecha = b.contactedOn.localeCompare(a.contactedOn)
      // Dos contactos el mismo día: desempata el orden de carga, si no el
      // «último» sería el que la base devolvió primero, o sea al azar.
      return porFecha !== 0 ? porFecha : b.createdAt.localeCompare(a.createdAt)
    })
    const ultimo = contactos[0]
    grupos.push({
      key,
      prospecto: ultimo.prospecto,
      contactos,
      ultimo,
      estado: ultimo.estado,
      proximoContacto: ultimo.nextContactOn,
    })
  }

  // Primero lo que hay que hacer, después lo que espera, al final lo
  // cerrado. Dentro de cada bloque, lo más urgente arriba.
  const peso: Record<SeguimientoEstado, number> = {
    'Pelota nuestra': 0,
    'Pelota de ellos': 1,
    Ganado: 2,
    Perdido: 3,
  }
  return grupos.sort((a, b) => {
    if (peso[a.estado] !== peso[b.estado]) return peso[a.estado] - peso[b.estado]
    // Con fecha para retomar, la más próxima primero; sin fecha, al fondo
    // del bloque, ordenados por contacto más reciente.
    if (a.proximoContacto && b.proximoContacto) {
      return a.proximoContacto.localeCompare(b.proximoContacto)
    }
    if (a.proximoContacto) return -1
    if (b.proximoContacto) return 1
    return b.ultimo.contactedOn.localeCompare(a.ultimo.contactedOn)
  })
}

/**
 * ¿Este proyecto tiene un plan de mantenimiento CARGADO?
 *
 * Distinto de «activo». La fila de `project_maintenance` existe siempre —la
 * crea un trigger al dar de alta el proyecto— con todo en cero, así que
 * `amount > 0` o una fecha o servicios cargados es lo que distingue un plan
 * de verdad de la fila vacía que viene de fábrica.
 *
 * Hace falta porque el estado y la existencia son dos preguntas distintas, y
 * confundirlas hacía desaparecer los planes pausados de TODAS las pantallas:
 * quedaban con su importe y su historial intactos pero invisibles, y sin
 * forma de volver a editarlos. Un plan pausado tiene que seguir estando a la
 * vista, justamente para poder reactivarlo.
 */
export function hasMaintenancePlan(m: Maintenance): boolean {
  return m.amount > 0 || m.startDate !== null || m.services.length > 0
}

export type AlertLevel = 'critical' | 'warning' | 'info'

export interface AlertItem {
  id: string
  level: AlertLevel
  category: string
  title: string
  detail: string
  projectId: string | null
  date: string | null
  /** Adónde lleva la alerta cuando no es un proyecto (las de Contenido). */
  href?: string
}

/**
 * Todos los campos son OBLIGATORIOS, y eso es el arreglo de un bug real.
 *
 * `maintenanceCharges` era opcional con default `[]`. La campana del header
 * y `/alertas` no lo pasaban y el dashboard sí, así que sin los cobros
 * `maintenancePeriods()` no encontraba nada que tapara los períodos y
 * marcaba como VENCIDO todo mantenimiento activo, aunque estuviera al día.
 * Tres vistas del mismo motor daban tres números distintos, y la que más se
 * ve — el punto rojo del header — era la que mentía.
 *
 * Un default vacío en una entrada de la que depende el resultado no ahorra
 * trabajo: esconde el olvido. Sin default, olvidarse es un error de
 * compilación y no una alerta fantasma que nadie sabe de dónde salió.
 */
interface AlertInput {
  projects: Project[]
  notes: Note[]
  tasks: Task[]
  /** Sin los cobros no hay forma de saber qué períodos quedaron impagos. */
  maintenanceCharges: MaintenanceCharge[]
  /** Ídem: un mes también se tapa cancelando su factura (paso 27). */
  facturas: Factura[]
  payments: Payment[]
  /** Si `11_tickets.sql` no está corrido llega vacío, y no hay alertas. */
  tickets: Ticket[]
  /** Ídem con `12_seguimientos.sql`. */
  seguimientos: Seguimiento[]
  /**
   * Contenido para Instagram. `null` = sin alertas de Contenido: la sección
   * está oculta o `42_contenido.sql` no se corrió. No es `[]` a propósito:
   * una lista vacía de verdad SÍ alerta (la semana no tiene nada).
   */
  piezas: Pieza[] | null
}

/** dd/mm, que es todo lo que entra en el detalle de una alerta. */
function shortDay(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

/**
 * Payments produce no alerts: they record money already received, so there
 * is no due date to fall behind. Recurring maintenance still does.
 */
export function buildAlerts({
  projects,
  notes,
  tasks,
  maintenanceCharges,
  facturas,
  payments,
  tickets,
  seguimientos,
  piezas,
}: AlertInput): AlertItem[] {
  const alerts: AlertItem[] = []

  // Maintenance charges
  for (const project of projects) {
    const { next, overdue, overdueTotal } = maintenancePeriods(
      project,
      maintenanceCharges,
      facturas,
      payments,
    )
    if (!next) continue
    // Una sola alerta por proyecto, aunque haya seis períodos sin cobrar:
    // el conteo y lo adeudado van en el detalle.
    if (overdue.length > 0) {
      alerts.push({
        id: `mnt-${project.id}`,
        level: 'critical',
        category: 'Mantenimientos',
        title: `Mantenimiento vencido · ${project.name}`,
        detail: `${overdue.length} cobro${overdue.length > 1 ? 's' : ''} sin registrar desde el ${shortDay(overdue[0])} · ${formatMoneyByCurrency(overdueTotal)}`,
        projectId: project.id,
        date: overdue[0],
      })
      continue
    }
    const d = daysUntil(next)
    if (d === null) continue
    if (d >= 0 && d <= 7) {
      alerts.push({
        id: `mnt-${project.id}`,
        level: 'warning',
        category: 'Mantenimientos',
        title: `Mantenimiento por cobrar · ${project.name}`,
        detail:
          d === 0
            ? `Se cobra hoy (${shortDay(next)})`
            : `Cobro en ${d} día(s) (${shortDay(next)})`,
        projectId: project.id,
        date: next,
      })
    }
  }

  const closed = ['Implementado', 'En mantenimiento', 'Finalizado']

  for (const project of projects) {
    // Delayed projects
    if (
      project.estimatedDelivery &&
      !closed.includes(project.status) &&
      (daysUntil(project.estimatedDelivery) ?? 0) < 0
    ) {
      alerts.push({
        id: `late-${project.id}`,
        level: 'warning',
        category: 'Proyectos',
        title: `Proyecto demorado · ${project.name}`,
        detail: `Entrega estimada ${project.estimatedDelivery} superada`,
        projectId: project.id,
        date: project.estimatedDelivery,
      })
    }

    // Blocked projects
    if (project.status === 'Bloqueado') {
      const openBlocker = tasks.find(
        (t) => t.projectId === project.id && t.kind === 'bloqueador' && !t.done,
      )
      alerts.push({
        id: `block-${project.id}`,
        level: 'critical',
        category: 'Proyectos',
        title: `Proyecto bloqueado · ${project.name}`,
        detail: openBlocker?.title ?? 'Requiere atención',
        projectId: project.id,
        date: project.updatedAt,
      })
    }

    // Domain expiry
    const dd = daysUntil(project.infrastructure.domainExpiry)
    if (dd !== null && dd <= 30) {
      alerts.push({
        id: `dom-${project.id}`,
        level: dd < 0 ? 'critical' : 'warning',
        category: 'Infraestructura',
        title: `Dominio por vencer · ${project.infrastructure.domain}`,
        detail:
          dd < 0
            ? `Venció hace ${Math.abs(dd)} día(s)`
            : `Vence en ${dd} día(s)`,
        projectId: project.id,
        date: project.infrastructure.domainExpiry,
      })
    }

    // Stale projects (no update in 21+ days) among active ones
    const stale = daysUntil(project.updatedAt)
    if (
      !closed.includes(project.status) &&
      project.status !== 'Idea' &&
      stale !== null &&
      stale <= -21
    ) {
      alerts.push({
        id: `stale-${project.id}`,
        level: 'info',
        category: 'Proyectos',
        title: `Sin actualizaciones · ${project.name}`,
        detail: `Última actualización hace ${Math.abs(stale)} días`,
        projectId: project.id,
        date: project.updatedAt,
      })
    }
  }

  // Notes with reminders
  for (const note of notes) {
    const d = daysUntil(note.reminderDate)
    if (d === null) continue
    if (d <= 7) {
      alerts.push({
        id: `note-${note.id}`,
        level: d < 0 ? 'warning' : 'info',
        category: 'Notas',
        title: `Recordatorio · ${note.title}`,
        detail: d < 0 ? `Venció hace ${Math.abs(d)} día(s)` : `En ${d} día(s)`,
        projectId: null,
        date: note.reminderDate,
      })
    }
  }

  // Tickets abiertos.
  //
  // Un grado 3 alerta desde el minuto cero: eso significa «hay que verlo
  // ya». Los grados 2 y 1 no alertan por existir — alertan por quedarse:
  // a los 7 y a los 30 días. Sin ese umbral la campana quedaría con un
  // renglón por cada pedido cargado y dejaría de leerse.
  const umbral: Record<1 | 2 | 3, number> = { 3: 0, 2: 7, 1: 30 }

  for (const ticket of tickets) {
    if (!isTicketOpen(ticket)) continue
    const dias = ticketAge(ticket) ?? 0
    if (dias < umbral[ticket.grade]) continue
    const project = projects.find((p) => p.id === ticket.projectId)
    alerts.push({
      id: `tk-${ticket.id}`,
      level: ticket.grade === 3 ? 'critical' : ticket.grade === 2 ? 'warning' : 'info',
      category: 'Tickets',
      title: `${ticket.kind} sin resolver · ${project?.name ?? 'proyecto eliminado'}`,
      // `dias === 0` es «menos de 24 horas», no «hoy»: `ticketAge()` mide
      // períodos corridos, así que un ticket de ayer a las 23:00 todavía da
      // cero a las 10 de la mañana. Decirle «cargado hoy» sería mentir por
      // un detalle de redondeo.
      detail:
        dias === 0
          ? `${ticket.title} — hace menos de un día, grado ${ticket.grade}`
          : `${ticket.title} — ${dias} día(s) abierto, grado ${ticket.grade}`,
      projectId: ticket.projectId,
      date: ticket.createdAt,
    })
  }

  // Seguimientos que hay que retomar.
  //
  // SÓLO los que tienen la pelota de nuestro lado. Si están esperando
  // ellos, no hay nada que hacer más que esperar, y una alerta ahí sería
  // ruido — es justamente la distinción que justifica que el estado exista.
  // Los cerrados (Ganado/Perdido) tampoco alertan aunque les haya quedado
  // una fecha vieja encima.
  //
  // La ventana de 7 días y el salto a warning cuando se pasa son los mismos
  // que usan los recordatorios de notas: son la misma clase de cosa
  // («acordate de esto tal día») y tratarlas distinto sólo haría que la
  // campana fuera menos previsible.
  for (const grupo of agruparSeguimientos(seguimientos)) {
    if (grupo.estado !== 'Pelota nuestra') continue
    const d = daysUntil(grupo.proximoContacto)
    if (d === null || d > 7) continue
    alerts.push({
      id: `seg-${grupo.key}`,
      level: d < 0 ? 'warning' : 'info',
      category: 'Seguimientos',
      title: `Retomar · ${grupo.prospecto}`,
      detail:
        d < 0
          ? `Había que volver a contactarlos hace ${Math.abs(d)} día(s)`
          : d === 0
            ? 'Hay que volver a contactarlos hoy'
            : `Hay que volver a contactarlos en ${d} día(s)`,
      projectId: null,
      date: grupo.proximoContacto,
    })
  }

  if (piezas) alerts.push(...alertasDeContenido(piezas))

  const order: Record<AlertLevel, number> = { critical: 0, warning: 1, info: 2 }
  return alerts.sort((a, b) => order[a.level] - order[b.level])
}

/**
 * Las alertas de Instagram. Tres cosas, nada más:
 *
 * - Un lugar del ritmo de ESTA semana que viene sin pieza. Hoy o mañana es
 *   warning; más adelante, info.
 * - La semana que viene incompleta. Info hasta el jueves; desde el viernes,
 *   warning: es cuando hay que decidir las ideas para llegar.
 * - Una pieza publicada sin números, a partir de `DIAS_PARA_NUMEROS`.
 *   Warning a los 10 días: Instagram guarda los de las historias dos
 *   semanas y después se pierden.
 *
 * Una pieza en producción con la fecha pasada también avisa: o se publicó y
 * nadie la marcó, o se cayó.
 *
 * Los ids llevan la fecha o la pieza: silenciar «la semana del 21» no tiene
 * que callar la del 28.
 */
function alertasDeContenido(piezas: Pieza[], hoy = todayIso()): AlertItem[] {
  const alerts: AlertItem[] = []
  const lunes = lunesDe(hoy)
  const proximo = sumarDias(lunes, 7)

  for (const l of lugaresDeSemana(lunes, piezas)) {
    if (l.pieza || l.fecha < hoy) continue
    const d = daysUntil(l.fecha) ?? 0
    alerts.push({
      id: `ig-${l.fecha}`,
      level: d <= 1 ? 'warning' : 'info',
      category: 'Instagram',
      title:
        d === 0
          ? `Hoy tocan ${l.que.toLowerCase()} y no hay nada`
          : `${l.label} ${shortDay(l.fecha)}: ${l.que.toLowerCase()} sin preparar`,
      detail: l.propuestas.length
        ? 'Hay una idea esperando que alguien la apruebe.'
        : 'Elegí una idea del banco o pedile una a la IA.',
      projectId: null,
      date: l.fecha,
      href: '/contenido',
    })
  }

  const siguiente = lugaresDeSemana(proximo, piezas)
  const cubiertos = siguiente.filter((l) => l.pieza).length
  if (cubiertos < siguiente.length) {
    const ideas = siguiente.reduce((n, l) => n + (l.pieza ? 0 : l.propuestas.length), 0)
    const diaDeHoy = daysUntil(proximo) ?? 7
    alerts.push({
      id: `ig-semana-${proximo}`,
      // Faltan 3 días o menos para el lunes: viernes, sábado o domingo.
      level: diaDeHoy <= 3 ? 'warning' : 'info',
      category: 'Instagram',
      title: `La semana que viene tiene ${cubiertos} de ${siguiente.length}`,
      detail: ideas
        ? `${ideas === 1 ? 'Hay una idea' : `Hay ${ideas} ideas`} para aprobar.`
        : 'Llenala con la IA o con ideas del banco.',
      projectId: null,
      date: proximo,
      href: '/contenido',
    })
  }

  for (const p of piezas) {
    if (
      p.fecha &&
      p.fecha < hoy &&
      (p.estado === 'en_produccion' || p.estado === 'lista')
    ) {
      alerts.push({
        id: `ig-pieza-${p.id}`,
        level: 'warning',
        category: 'Instagram',
        title: `¿Se publicó? · ${p.titulo}`,
        detail: `Era para el ${shortDay(p.fecha)} y sigue ${p.estado === 'lista' ? 'lista' : 'en producción'}.`,
        projectId: null,
        date: p.fecha,
        href: `/contenido/${p.id}`,
      })
    }
    if (faltanNumeros(p, hoy)) {
      const dias = diasPublicada(p, hoy) ?? 0
      alerts.push({
        id: `ig-numeros-${p.id}`,
        level: dias >= 10 ? 'warning' : 'info',
        category: 'Instagram',
        title: `Faltan los números · ${p.titulo}`,
        detail: `Publicada hace ${dias} día(s). Cargalos desde las estadísticas de Instagram.`,
        projectId: null,
        date: p.fecha,
        href: `/contenido/${p.id}#numeros`,
      })
    }
  }

  return alerts
}
