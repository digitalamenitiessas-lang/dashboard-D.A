'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { createClient } from './supabase/client'
import {
  PROJECT_SELECT,
  accountToRow,
  clientToRow,
  developmentToRow,
  fixedExpenseToRow,
  infrastructureToRow,
  maintenanceToRow,
  mapAccount,
  mapActivity,
  mapClient,
  mapFixedExpense,
  mapMaintenanceCharge,
  mapMovement,
  mapNote,
  mapPayment,
  mapProject,
  mapTask,
  movementToRow,
  noteToRow,
  facturaProveedorToRow,
  facturaToRow,
  maintenanceChargeToRow,
  mapFactura,
  mapFacturaProveedor,
  mapProveedor,
  mapAviso,
  mapPropuesta,
  mapSeguimiento,
  mapTicket,
  paymentToRow,
  projectToRow,
  proveedorToRow,
  seguimientoToRow,
  ticketToRow,
} from './mappers'
import type { Aviso } from './avisos'
import {
  aPieza,
  aSemana,
  filaPieza,
  type Pieza,
  type PiezaInput,
  type SemanaInstagram,
} from './contenido/datos'
import type {
  Plantilla,
  Propuesta,
  PropuestaEmitida,
} from './propuesta/schema'
import { formatMoney, formatMoneyWithCode, todayIso } from './format'
import {
  facturasDeMantenimientoQueFaltan,
  nombreDelPeriodo,
  type MesDeMantenimiento,
} from './derive'
import { siguienteNumero } from './facturas'
import type {
  Account,
  ActivityEntry,
  Client,
  Development,
  Factura,
  FacturaProveedor,
  FixedExpense,
  InfraCost,
  Infrastructure,
  Maintenance,
  MaintenanceCharge,
  MoneyMovement,
  Note,
  Payment,
  Project,
  ProjectStatus,
  Proveedor,
  Seguimiento,
  Task,
  TaskKind,
  Ticket,
} from './types'

export type NuevaFactura = Omit<Factura, 'id' | 'createdAt' | 'periodo'> & {
  periodo?: string | null
}

export interface NewProjectInput {
  name: string
  description: string
  type: Project['type']
  clientId: string | null
  ownerName: string
  contactPerson: string
  internalLead: string
  status: ProjectStatus
  priority: Project['priority']
  startDate: string | null
  estimatedDelivery: string | null
  quotedAmount: number
  currency: Project['currency']
}

interface StoreValue {
  loading: boolean
  error: string | null
  projects: Project[]
  clients: Client[]
  payments: Payment[]
  notes: Note[]
  activity: ActivityEntry[]
  tasks: Task[]
  maintenanceCharges: MaintenanceCharge[]
  accounts: Account[]
  movements: MoneyMovement[]
  /**
   * Los gastos comprometidos. Son un PLAN: lo que realmente se pagó vive en
   * `movements`, y el estado de cada período se deriva cruzando los dos
   * (`lib/gastos.ts`). Acá no hay nada de plata que haya salido.
   */
  fixedExpenses: FixedExpense[]
  /**
   * Reclamos y pedidos de clientes. Siempre contra un proyecto, y el estado
   * no se guarda: `resolvedAt` null = abierto. Ver `lib/types.ts`.
   */
  tickets: Ticket[]
  /**
   * Los acercamientos comerciales. Un renglón por CONTACTO; el hilo de un
   * prospecto y su estado se derivan con `agruparSeguimientos()`.
   */
  seguimientos: Seguimiento[]
  /**
   * Lo facturado. El estado de cada factura NO está acá: se calcula con
   * `lib/facturas.ts` a partir de los cobros imputados.
   */
  facturas: Factura[]
  /** A quién le pagamos. Espejo de `clients`, del lado de lo que sale. */
  proveedores: Proveedor[]
  /**
   * Lo que nos facturan. El estado tampoco está acá: sale de los
   * movimientos de caja imputados (`lib/proveedores.ts`).
   */
  facturasProveedor: FacturaProveedor[]
  /** False until `08_caja.sql` has been run on the database. */
  cajaReady: boolean
  /** False mientras no se haya corrido `10_gastos.sql`. Mismo degradado. */
  gastosReady: boolean
  /** False mientras no se haya corrido `11_tickets.sql`. Mismo degradado. */
  ticketsReady: boolean
  /** False mientras no se haya corrido `12_seguimientos.sql`. Ídem. */
  seguimientosReady: boolean
  /** False mientras no se haya corrido `16_facturas.sql`. Ídem. */
  facturasReady: boolean
  /**
   * False mientras no se haya corrido `27_facturas_de_mantenimiento.sql`: sin
   * `facturas.periodo` no se generan las facturas de cada mes ni se muestra
   * el campo para marcarlas.
   */
  periodosReady: boolean
  /** False mientras no se haya corrido `18_proveedores.sql`. Ídem. */
  proveedoresReady: boolean
  propuestas: PropuestaEmitida[]
  /** False mientras no se haya corrido `23_propuestas.sql`. Ídem. */
  propuestasReady: boolean
  /**
   * Devuelve la propuesta con su número, o `null` si falló.
   *
   * Rompe la convención de `Promise<boolean>` del resto de las mutaciones
   * porque quien llama necesita el número: va impreso en el PDF que se baja
   * inmediatamente después.
   */
  emitirPropuesta: (
    contenido: Propuesta,
    plantilla: Plantilla,
  ) => Promise<PropuestaEmitida | null>
  /**
   * Borra de verdad, no archiva. El número no se reusa: la secuencia sigue
   * avanzando, así que borrar la 7 no hace que la próxima sea la 7.
   */
  deletePropuesta: (id: string) => Promise<boolean>
  avisos: Aviso[]
  /** False mientras no se haya corrido `24_silenciar_avisos.sql`. Ídem. */
  avisosReady: boolean
  /**
   * Calla un aviso recurrente. `dias` en null = sin plazo.
   *
   * Nunca es para siempre: la base se lo levanta sola si la situación
   * empeora respecto de cuando se silenció. Ver `lib/avisos.ts`.
   */
  silenciarAviso: (
    asunto: string,
    dias: number | null,
    titulo?: string,
  ) => Promise<boolean>
  reactivarAviso: (asunto: string) => Promise<boolean>
  /** Contenido para Instagram (`42_contenido.sql`). */
  piezas: Pieza[]
  semanasInstagram: SemanaInstagram[]
  /** False mientras no se haya corrido `42_contenido.sql`. */
  contenidoReady: boolean
  /**
   * Sin `id` crea; con `id` cambia sólo lo que venga en `input`. Devuelve
   * la pieza como quedó en la base (con los sellos del trigger), o null.
   */
  guardarPieza: (input: PiezaInput, id?: string) => Promise<Pieza | null>
  borrarPieza: (id: string) => Promise<boolean>
  guardarSemanaInstagram: (
    semana: string,
    datos: Partial<Omit<SemanaInstagram, 'semana'>>,
  ) => Promise<boolean>
  refresh: () => Promise<void>

  // Toda mutación contesta si el dato quedó guardado: `true` si salió bien,
  // `false` si falló (el store ya avisó con un toast rojo). Quien llama tiene
  // que mirarlo antes de festejar: sin esto un diálogo cierra en verde
  // habiendo perdido la carga.

  // projects
  addProject: (input: NewProjectInput) => Promise<string | null>
  updateProject: (id: string, patch: Partial<Project>) => Promise<boolean>
  updateProjectStatus: (id: string, status: ProjectStatus) => Promise<boolean>
  deleteProject: (id: string) => Promise<boolean>
  updateDevelopment: (
    projectId: string,
    patch: Partial<Development>,
  ) => Promise<boolean>
  updateInfrastructure: (
    projectId: string,
    patch: Partial<Infrastructure>,
  ) => Promise<boolean>

  // tasks
  addTask: (
    projectId: string,
    kind: TaskKind,
    title: string,
  ) => Promise<boolean>
  toggleTask: (id: string, done: boolean) => Promise<boolean>
  deleteTask: (id: string) => Promise<boolean>

  // infrastructure costs
  addInfraCost: (
    projectId: string,
    cost: Omit<InfraCost, 'id'>,
  ) => Promise<boolean>
  deleteInfraCost: (projectId: string, costId: string) => Promise<boolean>

  // payments
  /** Devuelve el id del pago nuevo, o null si falló. */
  addPayment: (payment: Omit<Payment, 'id'>) => Promise<string | null>
  updatePayment: (id: string, patch: Partial<Payment>) => Promise<boolean>
  deletePayment: (id: string) => Promise<boolean>

  // clients
  addClient: (client: Omit<Client, 'id'>) => Promise<boolean>
  updateClient: (id: string, patch: Partial<Client>) => Promise<boolean>
  deleteClient: (id: string) => Promise<boolean>

  // notes
  addNote: (
    note: Omit<Note, 'id' | 'createdAt' | 'convertedToProjectId'>,
  ) => Promise<boolean>
  updateNote: (id: string, patch: Partial<Note>) => Promise<boolean>
  deleteNote: (id: string) => Promise<boolean>
  convertNoteToProject: (noteId: string) => Promise<string | null>

  // caja
  addAccount: (account: Omit<Account, 'id'>) => Promise<boolean>
  updateAccount: (id: string, patch: Partial<Account>) => Promise<boolean>
  deleteAccount: (id: string) => Promise<boolean>
  addMovement: (movement: Omit<MoneyMovement, 'id'>) => Promise<boolean>
  updateMovement: (
    id: string,
    patch: Partial<MoneyMovement>,
  ) => Promise<boolean>
  deleteMovement: (id: string) => Promise<boolean>

  // gastos fijos
  //
  // NO hay `payFixedExpense`, y es a propósito: un pago se registra con
  // `addMovement`, que ya existe. Una sola vía de escritura a
  // `money_movements` es la mitad de la defensa contra el doble conteo; la
  // otra mitad es el índice único (fixed_expense_id, period_start).
  addFixedExpense: (expense: Omit<FixedExpense, 'id'>) => Promise<boolean>
  updateFixedExpense: (
    id: string,
    patch: Partial<FixedExpense>,
  ) => Promise<boolean>
  deleteFixedExpense: (id: string) => Promise<boolean>

  // tickets
  //
  // No hay `setTicketStatus`: el estado es `resolvedAt`, así que resolver y
  // reabrir son las dos únicas transiciones y cada una tiene su método. Un
  // setter genérico dejaría escribir un estado sin fecha, que es justo lo
  // que el modelo evita.
  addTicket: (
    ticket: Omit<Ticket, 'id' | 'createdAt' | 'resolvedAt' | 'resolution'>,
  ) => Promise<boolean>
  updateTicket: (id: string, patch: Partial<Ticket>) => Promise<boolean>
  resolveTicket: (id: string, resolution: string) => Promise<boolean>
  reopenTicket: (id: string) => Promise<boolean>
  deleteTicket: (id: string) => Promise<boolean>

  // seguimientos
  //
  // No hay `setEstadoProspecto`: el estado de un prospecto es el del último
  // contacto, así que cambiarlo es cargar un contacto nuevo — que es lo que
  // de verdad pasó. Un setter dejaría mover el estado sin que quede registro
  // de por qué se movió.
  addSeguimiento: (
    seguimiento: Omit<Seguimiento, 'id' | 'createdAt' | 'prospectoKey'>,
  ) => Promise<boolean>
  updateSeguimiento: (
    id: string,
    patch: Partial<Seguimiento>,
  ) => Promise<boolean>
  deleteSeguimiento: (id: string) => Promise<boolean>

  // facturas
  //
  // No hay `setEstadoFactura`: el estado sale de los cobros imputados. Para
  // moverlo se imputa o se desimputa un cobro, que es lo que de verdad pasó.
  /** `periodo` opcional: sin el paso 27 no se manda. */
  addFactura: (factura: NuevaFactura) => Promise<boolean>
  updateFactura: (id: string, patch: Partial<Factura>) => Promise<boolean>
  deleteFactura: (id: string) => Promise<boolean>

  // proveedores
  addProveedor: (p: Omit<Proveedor, 'id' | 'createdAt'>) => Promise<boolean>
  updateProveedor: (id: string, patch: Partial<Proveedor>) => Promise<boolean>
  deleteProveedor: (id: string) => Promise<boolean>
  addFacturaProveedor: (
    f: Omit<FacturaProveedor, 'id' | 'createdAt'>,
  ) => Promise<boolean>
  updateFacturaProveedor: (
    id: string,
    patch: Partial<FacturaProveedor>,
  ) => Promise<boolean>
  deleteFacturaProveedor: (id: string) => Promise<boolean>

  // maintenance
  activateMaintenance: (
    id: string,
    maintenance: Partial<Maintenance>,
    options?: { markProjectInMaintenance?: boolean },
  ) => Promise<boolean>
  updateMaintenance: (
    id: string,
    maintenance: Partial<Maintenance>,
  ) => Promise<boolean>
  collectMaintenance: (
    id: string,
    data: {
      date: string
      amount: number
      method?: Payment['method']
      receipt?: string | null
      accountId?: string | null
      /**
       * En la que PAGÓ, que no siempre es la del plan: MALALA tiene el plan
       * en dólares y paga en pesos. Sin dato, la del plan.
       */
      currency?: Payment['currency']
    },
  ) => Promise<boolean>
  /**
   * Corregir o borrar un cobro ya registrado. No existían, y era el peor
   * agujero de corrección de datos de la app: un cobro con el importe, la
   * fecha o la cuenta equivocados ensucia AL MISMO TIEMPO el saldo de Caja
   * (`accountBalances()`), el total de /cobros y el conteo de períodos
   * vencidos de /mantenimientos — y sólo se arreglaba por SQL a mano.
   */
  updateMaintenanceCharge: (
    id: string,
    patch: Partial<MaintenanceCharge>,
  ) => Promise<boolean>
  deleteMaintenanceCharge: (id: string) => Promise<boolean>
  /**
   * La única forma de cobrar el mantenimiento desde el paso 32: un pago
   * imputado a la factura del mes, que se crea si todavía no existe.
   */
  cobrarMantenimiento: (
    project: Project,
    mes: MesDeMantenimiento,
    pago: Omit<Payment, 'id' | 'projectId' | 'facturaId' | 'concept'>,
  ) => Promise<string | null>
  /** Un pago suelto que era del mantenimiento, imputado a su mes. */
  imputarPagoAlMes: (
    payment: Payment,
    project: Project,
    mes: MesDeMantenimiento,
    aplicado: number | null,
  ) => Promise<boolean>
  /** Un cobro viejo de `maintenance_charges`, pasado a pago de su mes. */
  pasarCobroDeMantenimiento: (
    charge: MaintenanceCharge,
    project: Project,
    mes: MesDeMantenimiento,
    aplicado: number | null,
  ) => Promise<boolean>
}

/**
 * Los tres errores de Postgres del módulo de gastos que un usuario va a ver
 * sí o sí, traducidos a algo que se pueda leer y que además diga qué hacer.
 * El resto de los errores pasa crudo: inventarle una explicación a algo que
 * no conocemos es peor que mostrar el texto de la base.
 *
 * Los tres son defensas reales, no validaciones cosméticas, así que el
 * mensaje explica la salida en vez de pedir que se reintente:
 *
 *   - `money_movements_gasto_fijo_periodo_uidx` — el mismo período de un
 *     gasto fijo pagado dos veces (una desde Caja y otra desde el botón
 *     Pagar). La base rechaza el segundo.
 *   - `money_movements_fixed_expense_id_fkey` — el FK es RESTRICT: un plan
 *     con pagos no se borra. Aparece de dos maneras y por eso hace falta
 *     `scope`: borrando el gasto fijo, o borrando el proyecto, porque el
 *     cascade de `fixed_expenses_project_id_fkey` intenta llevarse el plan
 *     y el que aborta es igual este FK, con el mismo nombre en el mensaje.
 */
function enCriollo(e: unknown, scope?: 'proyecto'): string | null {
  const parts: string[] = [e instanceof Error ? e.message : String(e)]
  if (typeof e === 'object' && e !== null) {
    const { details, hint } = e as { details?: unknown; hint?: unknown }
    if (details) parts.push(String(details))
    if (hint) parts.push(String(hint))
  }
  const raw = parts.join(' ')

  if (raw.includes('money_movements_gasto_fijo_periodo_uidx')) {
    return 'Ese período ya está registrado como pagado. Si el pago se hizo en dos partes, editá el movimiento o cargá el resto como gasto suelto.'
  }
  if (
    raw.includes('money_movements_fixed_expense_id_fkey') ||
    raw.includes('fixed_expenses_project_id_fkey')
  ) {
    return scope === 'proyecto'
      ? 'El proyecto tiene un gasto fijo con pagos. Dale de baja primero.'
      : 'Este gasto fijo tiene pagos registrados: no se borra, se da de baja poniéndole fecha de fin.'
  }
  return null
}

const StoreContext = React.createContext<StoreValue | null>(null)

export function useStore() {
  const ctx = React.useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used within StoreProvider')
  return ctx
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const supabase = React.useMemo(() => createClient(), [])

  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [projects, setProjects] = React.useState<Project[]>([])
  const [clients, setClients] = React.useState<Client[]>([])
  const [payments, setPayments] = React.useState<Payment[]>([])
  const [notes, setNotes] = React.useState<Note[]>([])
  const [activity, setActivity] = React.useState<ActivityEntry[]>([])
  const [tasks, setTasks] = React.useState<Task[]>([])
  const [maintenanceCharges, setMaintenanceCharges] = React.useState<
    MaintenanceCharge[]
  >([])
  const [accounts, setAccounts] = React.useState<Account[]>([])
  const [movements, setMovements] = React.useState<MoneyMovement[]>([])
  const [fixedExpenses, setFixedExpenses] = React.useState<FixedExpense[]>([])
  const [tickets, setTickets] = React.useState<Ticket[]>([])
  const [seguimientos, setSeguimientos] = React.useState<Seguimiento[]>([])
  const [facturas, setFacturas] = React.useState<Factura[]>([])
  const [proveedores, setProveedores] = React.useState<Proveedor[]>([])
  const [facturasProveedor, setFacturasProveedor] = React.useState<
    FacturaProveedor[]
  >([])
  const [cajaReady, setCajaReady] = React.useState(true)
  const [gastosReady, setGastosReady] = React.useState(true)
  const [ticketsReady, setTicketsReady] = React.useState(true)
  const [seguimientosReady, setSeguimientosReady] = React.useState(true)
  const [facturasReady, setFacturasReady] = React.useState(true)
  // Arranca en false, al revés que los demás: generar facturas contra una
  // base sin la columna no degrada, falla. Recién se habilita cuando la
  // consulta confirma que está.
  const [periodosReady, setPeriodosReady] = React.useState(false)
  const [proveedoresReady, setProveedoresReady] = React.useState(true)
  const [propuestas, setPropuestas] = React.useState<PropuestaEmitida[]>([])
  const [propuestasReady, setPropuestasReady] = React.useState(true)
  const [avisos, setAvisos] = React.useState<Aviso[]>([])
  const [avisosReady, setAvisosReady] = React.useState(true)
  const [piezas, setPiezas] = React.useState<Pieza[]>([])
  const [semanasInstagram, setSemanasInstagram] = React.useState<SemanaInstagram[]>([])
  const [contenidoReady, setContenidoReady] = React.useState(true)

  /**
   * Surfaces the failure to the user and keeps it out of the happy path.
   *
   * `scope` sólo lo usa `enCriollo`, y hoy sólo para una cosa: distinguir el
   * FK del gasto fijo cuando el que se está borrando es el proyecto. La base
   * informa el mismo nombre de constraint en los dos casos.
   */
  const fail = React.useCallback(
    (action: string, e: unknown, scope?: 'proyecto') => {
      const message = e instanceof Error ? e.message : String(e)
      console.error(`[store] ${action}:`, e)
      toast.error(`No se pudo ${action}`, {
        description: enCriollo(e, scope) ?? message,
      })
    },
    [],
  )

  const refresh = React.useCallback(async () => {
    try {
      const [p, c, pay, n, a, t, mc, acc, mov, fe, tk, sg, fa, pv, fp, pr, av, per, cp, ism] =
        await Promise.all([
        supabase
          .from('projects')
          .select(PROJECT_SELECT)
          .order('updated_at', { ascending: false }),
        supabase.from('clients').select('*').order('name'),
        supabase
          .from('payments')
          .select('*')
          .order('paid_date', { ascending: false }),
        supabase.from('notes').select('*').order('created_at', { ascending: false }),
        supabase
          .from('activity')
          .select('*')
          .order('date', { ascending: false })
          .limit(100),
        supabase.from('project_tasks').select('*').order('created_at'),
        supabase
          .from('maintenance_charges')
          .select('*')
          .order('charged_on', { ascending: false }),
        supabase
          .from('accounts')
          .select('*')
          .order('archived')
          .order('sort_order')
          .order('name'),
        supabase
          .from('money_movements')
          .select('*')
          .order('moved_on', { ascending: false }),
        supabase.from('fixed_expenses').select('*').order('concept'),
        // Los abiertos primero (son los `resolved_at` nulos) y, dentro de
        // cada grupo, lo más urgente o lo más reciente arriba.
        //
        // DESCENDENTE con nullsFirst, no ascendente: tiene que dar el MISMO
        // orden que `sortTickets`, que es quien reordena la lista después de
        // cada mutación. Con ascendente los resueltos venían del más viejo
        // al más nuevo y la pestaña Resueltos se daba vuelta sola apenas
        // tocabas cualquier cosa.
        supabase
          .from('tickets')
          .select('*')
          .order('resolved_at', { ascending: false, nullsFirst: true })
          .order('grade', { ascending: false })
          .order('created_at', { ascending: false }),
        // Por prospecto y, adentro, el contacto más reciente primero: es el
        // mismo orden que espera `agruparSeguimientos()`.
        supabase
          .from('seguimientos')
          .select('*')
          .order('prospecto_key')
          .order('contacted_on', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('facturas')
          .select('*')
          .order('emitida_on', { ascending: false }),
        supabase.from('proveedores').select('*').order('nombre'),
        supabase
          .from('facturas_proveedor')
          .select('*')
          .order('emitida_on', { ascending: false }),
        // Por número descendente: la última que se mandó es la que se busca.
        supabase
          .from('propuestas')
          .select('*')
          .order('numero', { ascending: false }),
        supabase.from('avisos').select('*'),
        // Sólo para saber si existe la columna del paso 27. Con `*` no hay
        // forma de distinguir «no está» de «no hay facturas todavía».
        supabase.from('facturas').select('periodo').limit(1),
        supabase
          .from('contenido_piezas')
          .select('*')
          .order('fecha', { ascending: false, nullsFirst: true })
          .order('created_at', { ascending: false }),
        supabase
          .from('instagram_semanas')
          .select('*')
          .order('semana', { ascending: false }),
        ])

      // Caja is the newest module: if 08_caja.sql hasn't been run yet its
      // tables are simply missing. That shouldn't take down the whole app,
      // so it degrades to an empty Caja that says what to do.
      const missing = (e: typeof acc.error) =>
        !!e && (e.code === 'PGRST205' || /does not exist/i.test(e.message))

      const cajaMissing = [acc.error, mov.error].some(missing)
      setCajaReady(!cajaMissing)

      // Mismo criterio para gastos: sin `10_gastos.sql` la tabla no existe y
      // la pantalla degrada a un cartel que dice qué correr. Las tres
      // columnas nuevas de money_movements no hacen falta chequearlas: el
      // select es `*`, así que simplemente no vienen y el mapper las deja en
      // null.
      const gastosMissing = missing(fe.error)
      setGastosReady(!gastosMissing)

      // Y lo mismo para tickets: sin `11_tickets.sql` la tabla no existe y
      // la pantalla degrada al cartel que dice qué correr, en vez de tirar
      // abajo el resto de la app.
      const ticketsMissing = missing(tk.error)
      setTicketsReady(!ticketsMissing)

      const seguimientosMissing = missing(sg.error)
      setSeguimientosReady(!seguimientosMissing)

      const facturasMissing = missing(fa.error)
      setFacturasReady(!facturasMissing)
      setPeriodosReady(!facturasMissing && !per.error)

      const proveedoresMissing = missing(pv.error) || missing(fp.error)
      setProveedoresReady(!proveedoresMissing)

      const propuestasMissing = missing(pr.error)
      setPropuestasReady(!propuestasMissing)

      const avisosMissing = missing(av.error)
      setAvisosReady(!avisosMissing)

      const contenidoMissing = missing(cp.error) || missing(ism.error)
      setContenidoReady(!contenidoMissing)

      const firstError =
        p.error ||
        c.error ||
        pay.error ||
        n.error ||
        a.error ||
        t.error ||
        mc.error ||
        (cajaMissing ? null : acc.error || mov.error) ||
        (gastosMissing ? null : fe.error) ||
        (ticketsMissing ? null : tk.error) ||
        (seguimientosMissing ? null : sg.error) ||
        (facturasMissing ? null : fa.error) ||
        (proveedoresMissing ? null : pv.error || fp.error) ||
        (propuestasMissing ? null : pr.error) ||
        (avisosMissing ? null : av.error) ||
        (contenidoMissing ? null : cp.error || ism.error)
      if (firstError) throw firstError

      setProjects((p.data ?? []).map(mapProject))
      setClients((c.data ?? []).map(mapClient))
      setPayments((pay.data ?? []).map(mapPayment))
      setNotes((n.data ?? []).map(mapNote))
      setActivity((a.data ?? []).map(mapActivity))
      setTasks((t.data ?? []).map(mapTask))
      setMaintenanceCharges((mc.data ?? []).map(mapMaintenanceCharge))
      setAccounts((acc.data ?? []).map(mapAccount))
      setMovements((mov.data ?? []).map(mapMovement))
      setFixedExpenses((fe.data ?? []).map(mapFixedExpense))
      setTickets((tk.data ?? []).map(mapTicket))
      setSeguimientos((sg.data ?? []).map(mapSeguimiento))
      setFacturas((fa.data ?? []).map(mapFactura))
      setProveedores((pv.data ?? []).map(mapProveedor))
      setFacturasProveedor((fp.data ?? []).map(mapFacturaProveedor))
      setPropuestas((pr.data ?? []).map(mapPropuesta))
      setAvisos((av.data ?? []).map(mapAviso))
      setPiezas((cp.data ?? []).map(aPieza))
      setSemanasInstagram((ism.data ?? []).map(aSemana))
      setError(null)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setError(message)
      console.error('[store] refresh:', e)
    } finally {
      setLoading(false)
    }
  }, [supabase])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const logActivity = React.useCallback(
    async (entry: Omit<ActivityEntry, 'id' | 'date'>) => {
      const { data, error } = await supabase
        .from('activity')
        .insert({
          project_id: entry.projectId,
          type: entry.type,
          message: entry.message,
        })
        .select()
        .single()
      if (!error && data) {
        setActivity((prev) => [mapActivity(data), ...prev])
      }
    },
    [supabase],
  )

  /** Re-reads a single project (with its 1:1 children) into local state. */
  const reloadProject = React.useCallback(
    async (id: string) => {
      const { data, error } = await supabase
        .from('projects')
        .select(PROJECT_SELECT)
        .eq('id', id)
        .single()
      if (error || !data) return
      const mapped = mapProject(data)
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === id)
        return exists
          ? prev.map((p) => (p.id === id ? mapped : p))
          : [mapped, ...prev]
      })
    },
    [supabase],
  )

  // -------------------------------------------------------------------
  // Projects
  // -------------------------------------------------------------------
  const addProject = React.useCallback(
    async (input: NewProjectInput): Promise<string | null> => {
      try {
        const { data, error } = await supabase
          .from('projects')
          .insert(projectToRow(input))
          .select('id')
          .single()
        if (error) throw error

        await reloadProject(data.id)
        await logActivity({
          projectId: data.id,
          type: 'proyecto',
          message: `Nuevo proyecto: ${input.name}`,
        })
        return data.id
      } catch (e) {
        fail('crear el proyecto', e)
        return null
      }
    },
    [supabase, reloadProject, logActivity, fail],
  )

  const updateProject = React.useCallback(
    async (id: string, patch: Partial<Project>) => {
      try {
        const row = projectToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { error } = await supabase.from('projects').update(row).eq('id', id)
        if (error) throw error
        await reloadProject(id)
        return true
      } catch (e) {
        fail('guardar el proyecto', e)
        return false
      }
    },
    [supabase, reloadProject, fail],
  )

  const updateProjectStatus = React.useCallback(
    async (id: string, status: ProjectStatus) => {
      try {
        const { error } = await supabase
          .from('projects')
          .update({ status })
          .eq('id', id)
        if (error) throw error
        await reloadProject(id)
        const project = projects.find((p) => p.id === id)
        await logActivity({
          projectId: id,
          type: 'estado',
          message: `${project?.name ?? 'Proyecto'} pasó a "${status}"`,
        })
        return true
      } catch (e) {
        fail('cambiar el estado', e)
        return false
      }
    },
    [supabase, reloadProject, projects, logActivity, fail],
  )

  const deleteProject = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('projects').delete().eq('id', id)
        if (error) throw error
        setProjects((prev) => prev.filter((p) => p.id !== id))
        setPayments((prev) => prev.filter((p) => p.projectId !== id))
        setTasks((prev) => prev.filter((t) => t.projectId !== id))
        setMaintenanceCharges((prev) => prev.filter((c) => c.projectId !== id))
        // El FK de fixed_expenses es CASCADE: los planes del proyecto se
        // fueron con él.
        setFixedExpenses((prev) => prev.filter((f) => f.projectId !== id))
        // Y el de tickets también: `tickets.project_id` es CASCADE, así que
        // en la base ya no están. Sin esto quedaban en memoria apuntando a
        // un proyecto inexistente y la pantalla los mostraba como «Proyecto
        // eliminado» hasta la próxima recarga.
        setTickets((prev) => prev.filter((t) => t.projectId !== id))
        return true
      } catch (e) {
        // Si alguno de esos planes tenía pagos, el cascade lo frena el
        // RESTRICT de money_movements y no se borró nada: el mensaje lo
        // aclara.
        fail('eliminar el proyecto', e, 'proyecto')
        return false
      }
    },
    [supabase, fail],
  )

  const updateDevelopment = React.useCallback(
    async (projectId: string, patch: Partial<Development>) => {
      try {
        const { error } = await supabase
          .from('project_development')
          .update({ ...developmentToRow(patch), last_update: todayIso() })
          .eq('project_id', projectId)
        if (error) throw error
        // Touch the project so "última actualización" stays meaningful.
        await supabase
          .from('projects')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', projectId)
        await reloadProject(projectId)
        return true
      } catch (e) {
        fail('guardar el desarrollo', e)
        return false
      }
    },
    [supabase, reloadProject, fail],
  )

  const updateInfrastructure = React.useCallback(
    async (projectId: string, patch: Partial<Infrastructure>) => {
      try {
        const row = infrastructureToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { error } = await supabase
          .from('project_infrastructure')
          .update(row)
          .eq('project_id', projectId)
        if (error) throw error
        await reloadProject(projectId)
        return true
      } catch (e) {
        fail('guardar la infraestructura', e)
        return false
      }
    },
    [supabase, reloadProject, fail],
  )

  // -------------------------------------------------------------------
  // Tasks
  // -------------------------------------------------------------------
  const addTask = React.useCallback(
    async (projectId: string, kind: TaskKind, title: string) => {
      try {
        const { data, error } = await supabase
          .from('project_tasks')
          .insert({ project_id: projectId, kind, title })
          .select()
          .single()
        if (error) throw error
        setTasks((prev) => [...prev, mapTask(data)])
        return true
      } catch (e) {
        fail('agregar el pendiente', e)
        return false
      }
    },
    [supabase, fail],
  )

  const toggleTask = React.useCallback(
    async (id: string, done: boolean) => {
      try {
        const { data, error } = await supabase
          .from('project_tasks')
          .update({ done })
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setTasks((prev) => prev.map((t) => (t.id === id ? mapTask(data) : t)))
        return true
      } catch (e) {
        fail('actualizar el pendiente', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteTask = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase
          .from('project_tasks')
          .delete()
          .eq('id', id)
        if (error) throw error
        setTasks((prev) => prev.filter((t) => t.id !== id))
        return true
      } catch (e) {
        fail('eliminar el pendiente', e)
        return false
      }
    },
    [supabase, fail],
  )

  // -------------------------------------------------------------------
  // Infrastructure costs
  // -------------------------------------------------------------------
  const addInfraCost = React.useCallback(
    async (projectId: string, cost: Omit<InfraCost, 'id'>) => {
      try {
        const { error } = await supabase.from('infrastructure_costs').insert({
          project_id: projectId,
          concept: cost.concept,
          amount: cost.amount,
          currency: cost.currency,
          frequency: cost.frequency,
        })
        if (error) throw error
        await reloadProject(projectId)
        return true
      } catch (e) {
        fail('agregar el costo', e)
        return false
      }
    },
    [supabase, reloadProject, fail],
  )

  const deleteInfraCost = React.useCallback(
    async (projectId: string, costId: string) => {
      try {
        const { error } = await supabase
          .from('infrastructure_costs')
          .delete()
          .eq('id', costId)
        if (error) throw error
        await reloadProject(projectId)
        return true
      } catch (e) {
        fail('eliminar el costo', e)
        return false
      }
    },
    [supabase, reloadProject, fail],
  )

  // -------------------------------------------------------------------
  // Payments
  // -------------------------------------------------------------------
  const addPayment = React.useCallback(
    async (payment: Omit<Payment, 'id'>) => {
      try {
        const { data, error } = await supabase
          .from('payments')
          .insert(paymentToRow(payment))
          .select()
          .single()
        if (error) throw error
        // La lista viene ordenada por fecha de cobro descendente: un pago
        // nuevo va donde le toca por fecha, no al final.
        setPayments((prev) =>
          [mapPayment(data), ...prev].sort((a, b) =>
            b.paidDate.localeCompare(a.paidDate),
          ),
        )
        const project = projects.find((p) => p.id === payment.projectId)
        await logActivity({
          projectId: payment.projectId,
          type: 'pago',
          message: `Pago registrado: ${payment.concept} en ${project?.name ?? ''}`,
        })
        return data.id as string
      } catch (e) {
        fail('registrar el pago', e)
        return null
      }
    },
    [supabase, projects, logActivity, fail],
  )

  const updatePayment = React.useCallback(
    async (id: string, patch: Partial<Payment>) => {
      try {
        const row = paymentToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('payments')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setPayments((prev) =>
          prev
            .map((p) => (p.id === id ? mapPayment(data) : p))
            .sort((a, b) => b.paidDate.localeCompare(a.paidDate)),
        )
        return true
      } catch (e) {
        fail('guardar el pago', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deletePayment = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('payments').delete().eq('id', id)
        if (error) throw error
        setPayments((prev) => prev.filter((p) => p.id !== id))
        return true
      } catch (e) {
        fail('eliminar el pago', e)
        return false
      }
    },
    [supabase, fail],
  )

  // -------------------------------------------------------------------
  // Clients
  // -------------------------------------------------------------------
  const addClient = React.useCallback(
    async (client: Omit<Client, 'id'>) => {
      try {
        const { data, error } = await supabase
          .from('clients')
          .insert(clientToRow(client))
          .select()
          .single()
        if (error) throw error
        setClients((prev) =>
          [...prev, mapClient(data)].sort((a, b) => a.name.localeCompare(b.name)),
        )
        return true
      } catch (e) {
        fail('crear el cliente', e)
        return false
      }
    },
    [supabase, fail],
  )

  const updateClient = React.useCallback(
    async (id: string, patch: Partial<Client>) => {
      try {
        const row = clientToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('clients')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setClients((prev) =>
          prev
            .map((c) => (c.id === id ? mapClient(data) : c))
            .sort((a, b) => a.name.localeCompare(b.name)),
        )
        return true
      } catch (e) {
        fail('guardar el cliente', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteClient = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('clients').delete().eq('id', id)
        if (error) throw error
        setClients((prev) => prev.filter((c) => c.id !== id))
        // Projects keep existing with client_id set to null by the FK rule.
        await refresh()
        return true
      } catch (e) {
        fail('eliminar el cliente', e)
        return false
      }
    },
    [supabase, refresh, fail],
  )

  // -------------------------------------------------------------------
  // Notes
  // -------------------------------------------------------------------
  const addNote = React.useCallback(
    async (note: Omit<Note, 'id' | 'createdAt' | 'convertedToProjectId'>) => {
      try {
        const { data, error } = await supabase
          .from('notes')
          .insert(noteToRow(note))
          .select()
          .single()
        if (error) throw error
        setNotes((prev) => [mapNote(data), ...prev])
        await logActivity({
          projectId: note.projectId ?? null,
          type: 'nota',
          message: `Nueva nota: ${note.title}`,
        })
        return true
      } catch (e) {
        fail('crear la nota', e)
        return false
      }
    },
    [supabase, logActivity, fail],
  )

  const updateNote = React.useCallback(
    async (id: string, patch: Partial<Note>) => {
      try {
        const row = noteToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('notes')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setNotes((prev) => prev.map((n) => (n.id === id ? mapNote(data) : n)))
        return true
      } catch (e) {
        fail('guardar la nota', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteNote = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('notes').delete().eq('id', id)
        if (error) throw error
        setNotes((prev) => prev.filter((n) => n.id !== id))
        return true
      } catch (e) {
        fail('eliminar la nota', e)
        return false
      }
    },
    [supabase, fail],
  )

  const convertNoteToProject = React.useCallback(
    async (noteId: string): Promise<string | null> => {
      const note = notes.find((n) => n.id === noteId)
      if (!note) return null
      try {
        const { data, error } = await supabase
          .from('projects')
          .insert({
            name: note.title,
            description: note.content,
            type: 'propio',
            owner_name: 'Digital Amenities',
            internal_lead: note.author,
            status: 'Idea',
            priority: note.priority,
          })
          .select('id')
          .single()
        if (error) throw error

        const { error: noteError } = await supabase
          .from('notes')
          .update({ converted_to_project_id: data.id })
          .eq('id', noteId)
        if (noteError) throw noteError

        setNotes((prev) =>
          prev.map((n) =>
            n.id === noteId ? { ...n, convertedToProjectId: data.id } : n,
          ),
        )
        await reloadProject(data.id)
        await logActivity({
          projectId: data.id,
          type: 'proyecto',
          message: `Nota convertida en proyecto: ${note.title}`,
        })
        return data.id
      } catch (e) {
        fail('convertir la nota', e)
        return null
      }
    },
    [supabase, notes, reloadProject, logActivity, fail],
  )

  // -------------------------------------------------------------------
  // Caja: accounts and movements
  // -------------------------------------------------------------------
  const sortAccounts = (list: Account[]) =>
    [...list].sort(
      (a, b) =>
        Number(a.archived) - Number(b.archived) ||
        a.sortOrder - b.sortOrder ||
        a.name.localeCompare(b.name),
    )

  const addAccount = React.useCallback(
    async (account: Omit<Account, 'id'>) => {
      try {
        const { data, error } = await supabase
          .from('accounts')
          .insert(accountToRow(account))
          .select()
          .single()
        if (error) throw error
        setAccounts((prev) => sortAccounts([...prev, mapAccount(data)]))
        return true
      } catch (e) {
        fail('crear la cuenta', e)
        return false
      }
    },
    [supabase, fail],
  )

  const updateAccount = React.useCallback(
    async (id: string, patch: Partial<Account>) => {
      try {
        const row = accountToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('accounts')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setAccounts((prev) =>
          sortAccounts(prev.map((a) => (a.id === id ? mapAccount(data) : a))),
        )
        return true
      } catch (e) {
        fail('guardar la cuenta', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteAccount = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('accounts').delete().eq('id', id)
        if (error) throw error
        setAccounts((prev) => prev.filter((a) => a.id !== id))
        // Cobros pointing at it were cleared by the FK rule.
        await refresh()
        return true
      } catch (e) {
        // The FK on movements is RESTRICT: an account with history can't
        // be deleted, only archived.
        fail('eliminar la cuenta', e)
        return false
      }
    },
    [supabase, refresh, fail],
  )

  const addMovement = React.useCallback(
    async (movement: Omit<MoneyMovement, 'id'>) => {
      try {
        const { data, error } = await supabase
          .from('money_movements')
          .insert(movementToRow(movement))
          .select()
          .single()
        if (error) throw error
        setMovements((prev) =>
          [mapMovement(data), ...prev].sort((a, b) =>
            b.movedOn.localeCompare(a.movedOn),
          ),
        )
        return true
      } catch (e) {
        fail('registrar el movimiento', e)
        return false
      }
    },
    [supabase, fail],
  )

  const updateMovement = React.useCallback(
    async (id: string, patch: Partial<MoneyMovement>) => {
      try {
        const row = movementToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('money_movements')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setMovements((prev) =>
          prev
            .map((m) => (m.id === id ? mapMovement(data) : m))
            .sort((a, b) => b.movedOn.localeCompare(a.movedOn)),
        )
        return true
      } catch (e) {
        fail('guardar el movimiento', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteMovement = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase
          .from('money_movements')
          .delete()
          .eq('id', id)
        if (error) throw error
        setMovements((prev) => prev.filter((m) => m.id !== id))
        return true
      } catch (e) {
        fail('eliminar el movimiento', e)
        return false
      }
    },
    [supabase, fail],
  )

  // -------------------------------------------------------------------
  // Gastos fijos
  //
  // El plan, nada más. Pagar un período es un `addMovement` con
  // fixed_expense_id y period_start: acá no hay ninguna función que escriba
  // en money_movements, y eso no es un olvido.
  // -------------------------------------------------------------------
  const sortFixedExpenses = (list: FixedExpense[]) =>
    [...list].sort((a, b) => a.concept.localeCompare(b.concept))

  const addFixedExpense = React.useCallback(
    async (expense: Omit<FixedExpense, 'id'>) => {
      try {
        const { data, error } = await supabase
          .from('fixed_expenses')
          .insert(fixedExpenseToRow(expense))
          .select()
          .single()
        if (error) throw error
        setFixedExpenses((prev) =>
          sortFixedExpenses([...prev, mapFixedExpense(data)]),
        )
        return true
      } catch (e) {
        fail('crear el gasto fijo', e)
        return false
      }
    },
    [supabase, fail],
  )

  const updateFixedExpense = React.useCallback(
    async (id: string, patch: Partial<FixedExpense>) => {
      try {
        const row = fixedExpenseToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('fixed_expenses')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setFixedExpenses((prev) =>
          sortFixedExpenses(
            prev.map((f) => (f.id === id ? mapFixedExpense(data) : f)),
          ),
        )
        return true
      } catch (e) {
        fail('guardar el gasto fijo', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteFixedExpense = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase
          .from('fixed_expenses')
          .delete()
          .eq('id', id)
        if (error) throw error
        setFixedExpenses((prev) => prev.filter((f) => f.id !== id))
        return true
      } catch (e) {
        // Un plan con pagos no se borra: el FK es RESTRICT y `enCriollo`
        // explica que la salida es ponerle fecha de fin.
        fail('eliminar el gasto fijo', e)
        return false
      }
    },
    [supabase, fail],
  )

  // -------------------------------------------------------------------
  // Facturas
  //
  // Sin métodos de estado: Pendiente/Parcial/Cancelada salen de los cobros
  // imputados (`lib/facturas.ts`). Mover el estado es imputar o desimputar
  // un cobro, que es lo que de verdad ocurrió.
  // -------------------------------------------------------------------
  const addFactura = React.useCallback(
    async (factura: NuevaFactura) => {
      try {
        const { data, error } = await supabase
          .from('facturas')
          .insert(facturaToRow(factura))
          .select()
          .single()
        if (error) throw error
        setFacturas((prev) =>
          [mapFactura(data), ...prev].sort((a, b) =>
            b.emitidaOn.localeCompare(a.emitidaOn),
          ),
        )
        await logActivity({
          projectId: factura.projectId,
          type: 'pago',
          message: `Factura ${factura.numero} emitida`,
        })
        return true
      } catch (e) {
        fail('guardar la factura', e)
        return false
      }
    },
    [supabase, logActivity, fail],
  )

  const updateFactura = React.useCallback(
    async (id: string, patch: Partial<Factura>) => {
      try {
        const row = facturaToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('facturas')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setFacturas((prev) =>
          prev
            .map((f) => (f.id === id ? mapFactura(data) : f))
            .sort((a, b) => b.emitidaOn.localeCompare(a.emitidaOn)),
        )
        return true
      } catch (e) {
        fail('guardar la factura', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteFactura = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('facturas').delete().eq('id', id)
        if (error) throw error
        setFacturas((prev) => prev.filter((f) => f.id !== id))
        // El FK de `payments.factura_id` es SET NULL: los cobros que la
        // saldaban siguen existiendo y quedan sin imputar, que es lo correcto
        // —la plata entró igual— y la pantalla los muestra como tales.
        setPayments((prev) =>
          prev.map((p) => (p.facturaId === id ? { ...p, facturaId: null } : p)),
        )
        return true
      } catch (e) {
        fail('eliminar la factura', e)
        return false
      }
    },
    [supabase, fail],
  )

  /**
   * Las facturas de mantenimiento se generan solas: apenas se cancela la de
   * un mes aparece la del siguiente, y si nadie pagó, aparece igual cuando
   * abre su ventana de cobro. Qué falta lo decide
   * `facturasDeMantenimientoQueFaltan()`; acá sólo se guardan.
   *
   * Corre en el navegador y no en la base porque el número sigue la serie
   * que ya vienen usando (`siguienteNumero()`), y esa lógica vive acá. Que
   * dos pestañas lo hagan a la vez no duplica nada: el índice único de
   * (proyecto, período) rebota la segunda.
   *
   * Lo que falla una vez no se reintenta en esta sesión, para no tirar el
   * mismo error en cada render. Al recargar la página se vuelve a probar.
   */
  const generandoFacturas = React.useRef(false)
  const facturasQueFallaron = React.useRef(new Set<string>())
  const facturasQueChocaron = React.useRef(new Set<string>())
  React.useEffect(() => {
    if (loading || !periodosReady || generandoFacturas.current) return
    const pendientes = projects.flatMap((project) =>
      facturasDeMantenimientoQueFaltan(
        project,
        maintenanceCharges,
        facturas,
        payments,
      )
        .map((f) => ({ ...f, project, clave: `${project.id}:${f.periodo}` }))
        .filter((f) => !facturasQueFallaron.current.has(f.clave)),
    )
    if (pendientes.length === 0) return

    generandoFacturas.current = true
    void (async () => {
      const nuevas: Factura[] = []
      let choco = false
      for (const { project, periodo, emitidaOn, venceOn, clave } of pendientes) {
        const m = project.maintenance
        if (!project.clientId) {
          facturasQueFallaron.current.add(clave)
          continue
        }
        const numero =
          siguienteNumero([...nuevas, ...facturas]) ??
          `MNT-${periodo.slice(0, 7)}-${project.id.slice(0, 4).toUpperCase()}`
        const { data, error } = await supabase
          .from('facturas')
          .insert(
            facturaToRow({
              clienteId: project.clientId,
              projectId: project.id,
              numero,
              concepto: `Mantenimiento ${project.name} · ${nombreDelPeriodo(periodo)}`,
              emitidaOn,
              venceOn,
              importe: m.amount,
              moneda: m.currency,
              aplicado: null,
              notas: '',
              periodo,
            }),
          )
          .select()
          .single()
        if (error) {
          // 23505: otra pestaña ya la creó, o ya usó ese número. Se relee y
          // el efecto vuelve a mirar con lo que haya. Si la misma choca dos
          // veces ya no es una carrera, y se deja.
          if (
            error.code === '23505' &&
            !facturasQueChocaron.current.has(clave)
          ) {
            facturasQueChocaron.current.add(clave)
            choco = true
          } else {
            facturasQueFallaron.current.add(clave)
            console.error('[store] generar factura de mantenimiento:', error)
          }
          break
        }
        nuevas.push(mapFactura(data))
        await logActivity({
          projectId: project.id,
          type: 'mantenimiento',
          message: `Factura ${numero} generada: mantenimiento de ${nombreDelPeriodo(periodo)}`,
        })
      }

      if (choco) {
        const { data } = await supabase
          .from('facturas')
          .select('*')
          .order('emitida_on', { ascending: false })
        if (data) setFacturas(data.map(mapFactura))
      } else if (nuevas.length > 0) {
        setFacturas((prev) =>
          [...nuevas, ...prev].sort((a, b) =>
            b.emitidaOn.localeCompare(a.emitidaOn),
          ),
        )
      }
      if (nuevas.length > 0) {
        toast.success(
          nuevas.length === 1
            ? 'Se generó una factura de mantenimiento'
            : `Se generaron ${nuevas.length} facturas de mantenimiento`,
          { description: nuevas.map((f) => f.concepto).join(' · ') },
        )
      }
      generandoFacturas.current = false
    })()
  }, [
    loading,
    periodosReady,
    projects,
    maintenanceCharges,
    facturas,
    payments,
    supabase,
    logActivity,
  ])

  // -------------------------------------------------------------------
  // Proveedores
  //
  // Espejo de clientes. Los PAGOS no viven acá: son movimientos de caja
  // (`addMovement`) con `proveedorId` y `facturaProveedorId`. Una tabla
  // propia de pagos le daría dos fuentes al saldo de cada cuenta, que es
  // justo lo que el módulo de caja evita.
  // -------------------------------------------------------------------
  // -------------------------------------------------------------------
  // Propuestas
  //
  // Se emite al bajar el PDF, no al generarla con IA: un borrador que nunca
  // llegó a papel no es una propuesta. La numeración y el total los pone la
  // base —ver `supabase/23_propuestas.sql`— así que esto es una RPC y no un
  // insert: dos personas emitiendo a la vez no se pisan, y el total que
  // queda registrado no depende de que la pantalla haya sumado bien.
  // -------------------------------------------------------------------
  const emitirPropuesta = React.useCallback(
    async (contenido: Propuesta, plantilla: Plantilla) => {
      try {
        const { data, error } = await supabase
          .rpc('emitir_propuesta', {
            p_contenido: contenido,
            p_plantilla: plantilla,
          })
          .single()
        if (error) throw error
        const emitida = mapPropuesta(data as Record<string, unknown>)
        setPropuestas((prev) => [emitida, ...prev])
        return emitida
      } catch (e) {
        fail('emitir la propuesta', e)
        return null
      }
    },
    [supabase, fail],
  )

  /**
   * Se borra sin avisar por push, a diferencia de la emisión.
   *
   * La emisión avisa porque es información que los socios quieren: salió una
   * cotización y por tanto. Un borrado es casi siempre limpieza de pruebas, y
   * un aviso por cada una convierte las notificaciones en ruido — que es como
   * se deja de mirar la que sí importaba.
   */
  const deletePropuesta = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('propuestas').delete().eq('id', id)
        if (error) throw error
        setPropuestas((prev) => prev.filter((p) => p.id !== id))
        return true
      } catch (e) {
        fail('borrar la propuesta', e)
        return false
      }
    },
    [supabase, fail],
  )

  // -------------------------------------------------------------------
  // Contenido para Instagram
  // -------------------------------------------------------------------
  const guardarPieza = React.useCallback(
    async (input: PiezaInput, id?: string) => {
      try {
        const fila = filaPieza(input)
        const { data, error } = id
          ? await supabase.from('contenido_piezas').update(fila).eq('id', id).select().single()
          : await supabase.from('contenido_piezas').insert(fila).select().single()
        if (error) throw error
        const pieza = aPieza(data)
        setPiezas((prev) =>
          id ? prev.map((x) => (x.id === id ? pieza : x)) : [pieza, ...prev],
        )
        return pieza
      } catch (e) {
        fail(id ? 'guardar la pieza' : 'crear la pieza', e)
        return null
      }
    },
    [supabase, fail],
  )

  const borrarPieza = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('contenido_piezas').delete().eq('id', id)
        if (error) throw error
        setPiezas((prev) => prev.filter((x) => x.id !== id))
        return true
      } catch (e) {
        fail('borrar la pieza', e)
        return false
      }
    },
    [supabase, fail],
  )

  const guardarSemanaInstagram = React.useCallback(
    async (semana: string, datos: Partial<Omit<SemanaInstagram, 'semana'>>) => {
      try {
        const fila: Record<string, unknown> = { semana }
        if (datos.seguidores !== undefined) fila.seguidores = datos.seguidores
        if (datos.consultasTotales !== undefined) fila.consultas_totales = datos.consultasTotales
        if (datos.nota !== undefined) fila.nota = datos.nota
        const { data, error } = await supabase
          .from('instagram_semanas')
          .upsert(fila, { onConflict: 'semana' })
          .select()
          .single()
        if (error) throw error
        const guardada = aSemana(data)
        setSemanasInstagram((prev) =>
          [...prev.filter((x) => x.semana !== semana), guardada].sort((a, b) =>
            b.semana.localeCompare(a.semana),
          ),
        )
        return true
      } catch (e) {
        fail('guardar la semana', e)
        return false
      }
    },
    [supabase, fail],
  )

  // -------------------------------------------------------------------
  // Silenciar avisos
  //
  // Van por RPC y no por un update directo porque la base es la que sabe
  // con qué gravedad quedó silenciado cada asunto — ese número es el que
  // usa después para decidir si la cosa empeoró. Mandarlo desde acá sería
  // pedirle a la pantalla que repita una cuenta que ya está hecha del otro
  // lado, y dos cuentas que tienen que dar lo mismo terminan dando
  // distinto.
  // -------------------------------------------------------------------
  const silenciarAviso = React.useCallback(
    async (asunto: string, dias: number | null, titulo = '') => {
      try {
        const { data, error } = await supabase
          .rpc('silenciar_aviso', {
            p_asunto: asunto,
            p_dias: dias,
            p_titulo: titulo,
          })
          .single()
        if (error) throw error
        const aviso = mapAviso(data as Record<string, unknown>)
        setAvisos((prev) => [
          ...prev.filter((a) => a.asunto !== asunto),
          aviso,
        ])
        return true
      } catch (e) {
        fail('silenciar el aviso', e)
        return false
      }
    },
    [supabase, fail],
  )

  const reactivarAviso = React.useCallback(
    async (asunto: string) => {
      try {
        const { error } = await supabase.rpc('reactivar_aviso', {
          p_asunto: asunto,
        })
        if (error) throw error
        setAvisos((prev) =>
          prev.map((a) =>
            a.asunto === asunto
              ? {
                  ...a,
                  silenciadoAt: null,
                  silenciadoHasta: null,
                  silenciadoGravedad: null,
                }
              : a,
          ),
        )
        return true
      } catch (e) {
        fail('reactivar el aviso', e)
        return false
      }
    },
    [supabase, fail],
  )

  const addProveedor = React.useCallback(
    async (prov: Omit<Proveedor, 'id' | 'createdAt'>) => {
      try {
        const { data, error } = await supabase
          .from('proveedores')
          .insert(proveedorToRow(prov))
          .select()
          .single()
        if (error) throw error
        setProveedores((prev) =>
          [...prev, mapProveedor(data)].sort((a, b) =>
            a.nombre.localeCompare(b.nombre, 'es'),
          ),
        )
        return true
      } catch (e) {
        fail('guardar el proveedor', e)
        return false
      }
    },
    [supabase, fail],
  )

  const updateProveedor = React.useCallback(
    async (id: string, patch: Partial<Proveedor>) => {
      try {
        const row = proveedorToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('proveedores')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setProveedores((prev) =>
          prev
            .map((p) => (p.id === id ? mapProveedor(data) : p))
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
        )
        return true
      } catch (e) {
        fail('guardar el proveedor', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteProveedor = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('proveedores').delete().eq('id', id)
        if (error) throw error
        setProveedores((prev) => prev.filter((p) => p.id !== id))
        return true
      } catch (e) {
        // El FK de facturas_proveedor es RESTRICT: un proveedor con
        // facturas no se borra, porque esas facturas son historial de
        // plata.
        fail('eliminar el proveedor', e)
        return false
      }
    },
    [supabase, fail],
  )

  const addFacturaProveedor = React.useCallback(
    async (f: Omit<FacturaProveedor, 'id' | 'createdAt'>) => {
      try {
        const { data, error } = await supabase
          .from('facturas_proveedor')
          .insert(facturaProveedorToRow(f))
          .select()
          .single()
        if (error) throw error
        setFacturasProveedor((prev) =>
          [mapFacturaProveedor(data), ...prev].sort((a, b) =>
            b.emitidaOn.localeCompare(a.emitidaOn),
          ),
        )
        return true
      } catch (e) {
        fail('guardar la factura del proveedor', e)
        return false
      }
    },
    [supabase, fail],
  )

  const updateFacturaProveedor = React.useCallback(
    async (id: string, patch: Partial<FacturaProveedor>) => {
      try {
        const row = facturaProveedorToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('facturas_proveedor')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setFacturasProveedor((prev) =>
          prev
            .map((f) => (f.id === id ? mapFacturaProveedor(data) : f))
            .sort((a, b) => b.emitidaOn.localeCompare(a.emitidaOn)),
        )
        return true
      } catch (e) {
        fail('guardar la factura del proveedor', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteFacturaProveedor = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase
          .from('facturas_proveedor')
          .delete()
          .eq('id', id)
        if (error) throw error
        setFacturasProveedor((prev) => prev.filter((f) => f.id !== id))
        // El FK del movimiento es SET NULL: los pagos que la saldaban
        // siguen existiendo y quedan sin imputar. Esa plata salió igual.
        setMovements((prev) =>
          prev.map((m) =>
            m.facturaProveedorId === id
              ? { ...m, facturaProveedorId: null }
              : m,
          ),
        )
        return true
      } catch (e) {
        fail('eliminar la factura del proveedor', e)
        return false
      }
    },
    [supabase, fail],
  )

  // -------------------------------------------------------------------
  // Maintenance
  // -------------------------------------------------------------------

  /**
   * Deja `last_collected_date` diciendo la verdad: el máximo `charged_on`
   * real del proyecto, o null si no le quedó ningún cobro.
   *
   * Es dato DERIVADO —el README lo marca como no confiable y la mora se
   * calcula contra `maintenance_charges`, nunca contra esta fecha— pero
   * mientras la columna exista conviene que no mienta. Se lee de la base y
   * no del array en memoria a propósito: es la fuente que puede tener
   * cobros que esta sesión todavía no vio.
   */
  /**
   * El último cobro del plan. Desde el paso 32 el mantenimiento se cobra
   * como pago imputado a la factura del mes, así que se mira eso además de
   * los cobros viejos de `maintenance_charges`.
   */
  const recalcularUltimoCobro = React.useCallback(
    async (projectId: string) => {
      const { data, error } = await supabase
        .from('maintenance_charges')
        .select('charged_on')
        .eq('project_id', projectId)
        .order('charged_on', { ascending: false })
        .limit(1)
      if (error) throw error
      const { data: pagos, error: pErr } = await supabase
        .from('payments')
        .select('paid_date, facturas!inner(periodo)')
        .eq('project_id', projectId)
        .not('facturas.periodo', 'is', null)
        .order('paid_date', { ascending: false })
        .limit(1)
      if (pErr) throw pErr
      const fechas = [
        data?.[0]?.charged_on as string | undefined,
        pagos?.[0]?.paid_date as string | undefined,
      ].filter((f): f is string => !!f)
      const ultimo = fechas.sort().at(-1) ?? null
      const { error: mErr } = await supabase
        .from('project_maintenance')
        .update({ last_collected_date: ultimo })
        .eq('project_id', projectId)
      if (mErr) throw mErr
    },
    [supabase],
  )

  const updateMaintenance = React.useCallback(
    async (id: string, maintenance: Partial<Maintenance>) => {
      try {
        const row = maintenanceToRow(maintenance)
        if (Object.keys(row).length === 0) return true
        const { error } = await supabase
          .from('project_maintenance')
          .update(row)
          .eq('project_id', id)
        if (error) throw error
        await reloadProject(id)
        return true
      } catch (e) {
        fail('guardar el mantenimiento', e)
        return false
      }
    },
    [supabase, reloadProject, fail],
  )

  const activateMaintenance = React.useCallback(
    async (
      id: string,
      maintenance: Partial<Maintenance>,
      options?: { markProjectInMaintenance?: boolean },
    ) => {
      try {
        const { error } = await supabase
          .from('project_maintenance')
          // Sólo `status`: `active` es una columna generada a partir de él
          // y Postgres rechaza que se le escriba encima. Activar es mover
          // el estado, y nada más.
          .update({ ...maintenanceToRow(maintenance), status: 'Activo' })
          .eq('project_id', id)
        if (error) throw error

        // A plan can be set up before delivery, so the project's status is
        // only moved when the caller says so.
        if (options?.markProjectInMaintenance !== false) {
          const { error: statusError } = await supabase
            .from('projects')
            .update({ status: 'En mantenimiento' })
            .eq('id', id)
          if (statusError) throw statusError
        }

        await reloadProject(id)
        const project = projects.find((p) => p.id === id)
        await logActivity({
          projectId: id,
          type: 'mantenimiento',
          message: `Mantenimiento activado en ${project?.name ?? ''}`,
        })
        return true
      } catch (e) {
        fail('activar el mantenimiento', e)
        return false
      }
    },
    [supabase, reloadProject, projects, logActivity, fail],
  )

  const collectMaintenance = React.useCallback(
    async (
      id: string,
      data: {
        date: string
        amount: number
        method?: Payment['method']
        receipt?: string | null
        accountId?: string | null
        currency?: Payment['currency']
      },
    ) => {
      try {
        const project = projects.find((p) => p.id === id)
        // La moneda sale del diálogo o, sin dato, del plan. Si el proyecto
        // no está en memoria se aborta en vez de asumir dólares: era el único
        // lugar de la app que podía violar solo la regla de no mezclar
        // monedas, y un cobro de ARS 200.000 guardado como USD 200.000 rompe
        // el saldo de la cuenta, el total cobrado y el MRR sin que nada avise.
        if (!project) {
          fail(
            'registrar el cobro de mantenimiento',
            new Error(
              'No se encontró el proyecto en memoria, así que no se puede saber en qué moneda es el cobro. Recargá la página y probá de nuevo.',
            ),
          )
          return false
        }
        const moneda = data.currency ?? project.maintenance.currency

        const { data: charge, error } = await supabase
          .from('maintenance_charges')
          .insert(
            maintenanceChargeToRow({
              projectId: id,
              chargedOn: data.date,
              amount: data.amount,
              currency: moneda,
              method: data.method ?? null,
              receipt: data.receipt ?? null,
              accountId: data.accountId ?? null,
            }),
          )
          .select()
          .single()
        if (error) throw error
        setMaintenanceCharges((prev) =>
          [mapMaintenanceCharge(charge), ...prev].sort((a, b) =>
            b.chargedOn.localeCompare(a.chargedOn),
          ),
        )

        // `last_collected_date` es dato DERIVADO y el README lo marca como
        // no confiable, pero mientras exista conviene que no mienta: se
        // recalcula como el máximo real de los cobros del proyecto en vez de
        // pisarse con la fecha del último que se cargó. Sin esto, cargar un
        // cobro retroactivo movía la fecha hacia atrás y nada la recalculaba.
        await recalcularUltimoCobro(id)

        await reloadProject(id)
        // El monto va con el CÓDIGO de moneda, no con el símbolo. El
        // comentario decía esto desde el principio pero el código usaba
        // `formatMoney`, que rinde un «$» pelado: el historial de actividad
        // mezcla proyectos en USD y en ARS, así que era exactamente el lugar
        // donde el símbolo solo no dice nada.
        const collected = formatMoneyWithCode(data.amount, moneda)
        await logActivity({
          projectId: id,
          type: 'mantenimiento',
          message: `Mantenimiento cobrado en ${project.name} (${collected})`,
        })
        return true
      } catch (e) {
        fail('registrar el cobro de mantenimiento', e)
        return false
      }
    },
    [supabase, reloadProject, projects, logActivity, fail],
  )

  const updateMaintenanceCharge = React.useCallback(
    async (id: string, patch: Partial<MaintenanceCharge>) => {
      try {
        const row = maintenanceChargeToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('maintenance_charges')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        const charge = mapMaintenanceCharge(data)
        setMaintenanceCharges((prev) =>
          prev
            .map((c) => (c.id === id ? charge : c))
            .sort((a, b) => b.chargedOn.localeCompare(a.chargedOn)),
        )
        // Si se movió la fecha, la derivada del plan queda vieja.
        await recalcularUltimoCobro(charge.projectId)
        await reloadProject(charge.projectId)
        return true
      } catch (e) {
        fail('guardar el cobro de mantenimiento', e)
        return false
      }
    },
    [supabase, recalcularUltimoCobro, reloadProject, fail],
  )

  const deleteMaintenanceCharge = React.useCallback(
    async (id: string) => {
      // El proyecto se lee ANTES de borrar: después la fila ya no está y no
      // habría contra qué recalcular la fecha del plan.
      const previo = maintenanceCharges.find((c) => c.id === id)
      try {
        const { error } = await supabase
          .from('maintenance_charges')
          .delete()
          .eq('id', id)
        if (error) throw error
        setMaintenanceCharges((prev) => prev.filter((c) => c.id !== id))
        if (previo) {
          await recalcularUltimoCobro(previo.projectId)
          await reloadProject(previo.projectId)
        }
        return true
      } catch (e) {
        fail('eliminar el cobro de mantenimiento', e)
        return false
      }
    },
    [supabase, maintenanceCharges, recalcularUltimoCobro, reloadProject, fail],
  )

  // -------------------------------------------------------------------
  // Cobrar mantenimiento (paso 32): siempre un pago imputado a su mes
  // -------------------------------------------------------------------

  /**
   * La factura del mes: la que ya existe o una nueva, igual a las que genera
   * sola la app. Si otra pestaña la creó recién, se relee en vez de fallar.
   */
  const facturaDelMes = React.useCallback(
    async (project: Project, mes: MesDeMantenimiento): Promise<Factura> => {
      if (mes.factura) return mes.factura
      if (!project.clientId) {
        throw new Error(
          'El proyecto no tiene cliente, y una factura siempre se le emite a alguien. Asignale un cliente al proyecto.',
        )
      }
      const m = project.maintenance
      const { data, error } = await supabase
        .from('facturas')
        .insert(
          facturaToRow({
            clienteId: project.clientId,
            projectId: project.id,
            numero:
              siguienteNumero(facturas) ??
              `MNT-${mes.periodo.slice(0, 7)}-${project.id.slice(0, 4).toUpperCase()}`,
            concepto: `Mantenimiento ${project.name} · ${nombreDelPeriodo(mes.periodo)}`,
            emitidaOn: mes.emitidaOn,
            venceOn: mes.venceOn,
            importe: m.amount,
            moneda: m.currency,
            aplicado: null,
            notas: '',
            periodo: mes.periodo,
          }),
        )
        .select()
        .single()
      if (!error) {
        const nueva = mapFactura(data)
        setFacturas((prev) =>
          [nueva, ...prev].sort((a, b) => b.emitidaOn.localeCompare(a.emitidaOn)),
        )
        return nueva
      }
      if (error.code !== '23505') throw error
      const { data: existente, error: rErr } = await supabase
        .from('facturas')
        .select('*')
        .eq('project_id', project.id)
        .eq('periodo', mes.periodo)
        .single()
      if (rErr) throw error
      const factura = mapFactura(existente)
      setFacturas((prev) =>
        prev.some((f) => f.id === factura.id) ? prev : [factura, ...prev],
      )
      return factura
    },
    [supabase, facturas],
  )

  const cobrarMantenimiento = React.useCallback(
    async (
      project: Project,
      mes: MesDeMantenimiento,
      pago: Omit<Payment, 'id' | 'projectId' | 'facturaId' | 'concept'>,
    ) => {
      try {
        const factura = await facturaDelMes(project, mes)
        const concept = `Mantenimiento · ${nombreDelPeriodo(mes.periodo)}`
        const { data, error } = await supabase
          .from('payments')
          .insert(
            paymentToRow({
              ...pago,
              projectId: project.id,
              facturaId: factura.id,
              concept,
              appliedAmount:
                pago.currency === factura.moneda ? null : pago.appliedAmount,
            }),
          )
          .select()
          .single()
        if (error) throw error
        setPayments((prev) =>
          [mapPayment(data), ...prev].sort((a, b) =>
            b.paidDate.localeCompare(a.paidDate),
          ),
        )
        await logActivity({
          projectId: project.id,
          type: 'mantenimiento',
          message: `Mantenimiento cobrado: ${nombreDelPeriodo(mes.periodo)}`,
        })
        await recalcularUltimoCobro(project.id)
        await reloadProject(project.id)
        return data.id as string
      } catch (e) {
        fail('cobrar el mantenimiento', e)
        return null
      }
    },
    [supabase, facturaDelMes, logActivity, recalcularUltimoCobro, reloadProject, fail],
  )

  const imputarPagoAlMes = React.useCallback(
    async (
      payment: Payment,
      project: Project,
      mes: MesDeMantenimiento,
      aplicado: number | null,
    ) => {
      try {
        const factura = await facturaDelMes(project, mes)
        // «Mantenimiento» a secas pasa a decir de qué mes es; un concepto
        // que alguien escribió con más detalle se respeta.
        const concept =
          payment.concept.trim().toLowerCase() === 'mantenimiento'
            ? `Mantenimiento · ${nombreDelPeriodo(mes.periodo)}`
            : payment.concept
        const patch: Partial<Payment> = {
          facturaId: factura.id,
          concept,
          appliedAmount: payment.currency === factura.moneda ? null : aplicado,
        }
        const { data, error } = await supabase
          .from('payments')
          .update(paymentToRow(patch))
          .eq('id', payment.id)
          .select()
          .single()
        if (error) throw error
        setPayments((prev) =>
          prev.map((p) => (p.id === payment.id ? mapPayment(data) : p)),
        )
        await recalcularUltimoCobro(project.id)
        await reloadProject(project.id)
        return true
      } catch (e) {
        fail('imputar el pago a su mes', e)
        return false
      }
    },
    [supabase, facturaDelMes, recalcularUltimoCobro, reloadProject, fail],
  )

  const pasarCobroDeMantenimiento = React.useCallback(
    async (
      charge: MaintenanceCharge,
      project: Project,
      mes: MesDeMantenimiento,
      aplicado: number | null,
    ) => {
      try {
        const factura = await facturaDelMes(project, mes)
        const { data, error } = await supabase
          .rpc('pasar_cobro_de_mantenimiento', {
            p_charge_id: charge.id,
            p_factura_id: factura.id,
            p_aplicado: charge.currency === factura.moneda ? null : aplicado,
          })
          .single()
        if (error) {
          if (error.code === 'PGRST202') {
            throw new Error(
              'Falta correr supabase/32_un_solo_cobro_de_mantenimiento.sql.',
            )
          }
          throw error
        }
        setMaintenanceCharges((prev) => prev.filter((c) => c.id !== charge.id))
        setPayments((prev) =>
          [mapPayment(data as Parameters<typeof mapPayment>[0]), ...prev].sort(
            (a, b) => b.paidDate.localeCompare(a.paidDate),
          ),
        )
        await recalcularUltimoCobro(project.id)
        await reloadProject(project.id)
        return true
      } catch (e) {
        fail('pasar el cobro a su mes', e)
        return false
      }
    },
    [supabase, facturaDelMes, recalcularUltimoCobro, reloadProject, fail],
  )

  // -------------------------------------------------------------------
  // Tickets
  //
  // El orden es el mismo que pide el `refresh`: abiertos arriba, y dentro
  // de cada grupo el grado más alto primero. Se reordena en memoria después
  // de cada mutación en vez de volver a pedir la lista: resolver un ticket
  // lo tiene que mandar al fondo en el acto, y un refetch por click es un
  // viaje a la base para reacomodar cinco filas.
  // -------------------------------------------------------------------
  const sortTickets = React.useCallback((list: Ticket[]) => {
    return [...list].sort((a, b) => {
      const abiertoA = a.resolvedAt === null
      const abiertoB = b.resolvedAt === null
      if (abiertoA !== abiertoB) return abiertoA ? -1 : 1
      if (!abiertoA) {
        // Entre resueltos manda el más recientemente resuelto.
        return (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? '')
      }
      if (a.grade !== b.grade) return b.grade - a.grade
      return b.createdAt.localeCompare(a.createdAt)
    })
  }, [])

  const addTicket = React.useCallback(
    async (
      ticket: Omit<Ticket, 'id' | 'createdAt' | 'resolvedAt' | 'resolution'>,
    ) => {
      try {
        const { data, error } = await supabase
          .from('tickets')
          .insert(ticketToRow(ticket))
          .select()
          .single()
        if (error) throw error
        setTickets((prev) => sortTickets([mapTicket(data), ...prev]))
        await logActivity({
          projectId: ticket.projectId,
          type: 'ticket',
          message: `Ticket nuevo (grado ${ticket.grade}): ${ticket.title}`,
        })
        return true
      } catch (e) {
        fail('crear el ticket', e)
        return false
      }
    },
    [supabase, sortTickets, logActivity, fail],
  )

  const updateTicket = React.useCallback(
    async (id: string, patch: Partial<Ticket>) => {
      try {
        const row = ticketToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('tickets')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setTickets((prev) =>
          sortTickets(prev.map((t) => (t.id === id ? mapTicket(data) : t))),
        )
        return true
      } catch (e) {
        fail('guardar el ticket', e)
        return false
      }
    },
    [supabase, sortTickets, fail],
  )

  /**
   * Resolver es poner la fecha, porque la fecha ES el estado. Se manda un
   * instante ISO y no `todayIso()`: `resolved_at` es timestamptz, no una
   * fecha-día, así que acá el UTC de `toISOString()` es lo correcto y no
   * el error que `lib/format.ts` advierte para las columnas `date`.
   *
   * La condición `is('resolved_at', null)` no es decorativa: si dos
   * personas tocan Resolver casi al mismo tiempo desde dos celulares, la
   * segunda no piso la resolución de la primera — no encuentra fila, y el
   * store lo dice en vez de sobrescribir en silencio.
   */
  const resolveTicket = React.useCallback(
    async (id: string, resolution: string) => {
      try {
        const { data, error } = await supabase
          .from('tickets')
          .update({
            resolved_at: new Date().toISOString(),
            resolution: resolution.trim(),
          })
          .eq('id', id)
          .is('resolved_at', null)
          .select()
          .maybeSingle()
        if (error) throw error
        if (!data) {
          toast.info('Ese ticket ya estaba resuelto', {
            description: 'Alguien lo resolvió antes. Recargá para ver cómo quedó.',
          })
          return false
        }
        const ticket = mapTicket(data)
        setTickets((prev) =>
          sortTickets(prev.map((t) => (t.id === id ? ticket : t))),
        )
        await logActivity({
          projectId: ticket.projectId,
          type: 'ticket',
          message: `Ticket resuelto: ${ticket.title}`,
        })
        return true
      } catch (e) {
        fail('resolver el ticket', e)
        return false
      }
    },
    [supabase, sortTickets, logActivity, fail],
  )

  /** Reabrir es sacarle la fecha. La resolución se borra con ella: si vuelve
   *  a estar abierto, lo que se había hecho no alcanzó. */
  const reopenTicket = React.useCallback(
    async (id: string) => {
      try {
        const { data, error } = await supabase
          .from('tickets')
          .update({ resolved_at: null, resolution: '' })
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        const ticket = mapTicket(data)
        setTickets((prev) =>
          sortTickets(prev.map((t) => (t.id === id ? ticket : t))),
        )
        await logActivity({
          projectId: ticket.projectId,
          type: 'ticket',
          message: `Ticket reabierto: ${ticket.title}`,
        })
        return true
      } catch (e) {
        fail('reabrir el ticket', e)
        return false
      }
    },
    [supabase, sortTickets, logActivity, fail],
  )

  const deleteTicket = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase.from('tickets').delete().eq('id', id)
        if (error) throw error
        setTickets((prev) => prev.filter((t) => t.id !== id))
        return true
      } catch (e) {
        fail('eliminar el ticket', e)
        return false
      }
    },
    [supabase, fail],
  )

  // -------------------------------------------------------------------
  // Seguimientos
  //
  // No se reordena en memoria como los tickets: acá el orden que importa es
  // el de los GRUPOS, y ese lo arma `agruparSeguimientos()` en cada render a
  // partir de la lista. Alcanza con que la lista tenga los datos correctos.
  // -------------------------------------------------------------------
  const addSeguimiento = React.useCallback(
    async (
      seguimiento: Omit<Seguimiento, 'id' | 'createdAt' | 'prospectoKey'>,
    ) => {
      try {
        const { data, error } = await supabase
          .from('seguimientos')
          .insert(seguimientoToRow(seguimiento))
          .select()
          .single()
        if (error) throw error
        setSeguimientos((prev) => [mapSeguimiento(data), ...prev])
        await logActivity({
          projectId: null,
          type: 'nota',
          message: `Seguimiento: ${seguimiento.kind.toLowerCase()} con ${seguimiento.prospecto}`,
        })
        return true
      } catch (e) {
        fail('guardar el seguimiento', e)
        return false
      }
    },
    [supabase, logActivity, fail],
  )

  const updateSeguimiento = React.useCallback(
    async (id: string, patch: Partial<Seguimiento>) => {
      try {
        const row = seguimientoToRow(patch)
        if (Object.keys(row).length === 0) return true
        const { data, error } = await supabase
          .from('seguimientos')
          .update(row)
          .eq('id', id)
          .select()
          .single()
        if (error) throw error
        setSeguimientos((prev) =>
          prev.map((s) => (s.id === id ? mapSeguimiento(data) : s)),
        )
        return true
      } catch (e) {
        fail('guardar el seguimiento', e)
        return false
      }
    },
    [supabase, fail],
  )

  const deleteSeguimiento = React.useCallback(
    async (id: string) => {
      try {
        const { error } = await supabase
          .from('seguimientos')
          .delete()
          .eq('id', id)
        if (error) throw error
        setSeguimientos((prev) => prev.filter((s) => s.id !== id))
        return true
      } catch (e) {
        fail('eliminar el seguimiento', e)
        return false
      }
    },
    [supabase, fail],
  )

  // Sin memoizar, cada render del provider arma un objeto nuevo y despierta
  // a todas las pantallas que leen el store aunque no haya cambiado un dato.
  const value = React.useMemo<StoreValue>(
    () => ({
      loading,
      error,
      projects,
      clients,
      payments,
      notes,
      activity,
      tasks,
      maintenanceCharges,
      accounts,
      movements,
      fixedExpenses,
      tickets,
      seguimientos,
      facturas,
      proveedores,
      facturasProveedor,
      cajaReady,
      gastosReady,
      ticketsReady,
      seguimientosReady,
      facturasReady,
      periodosReady,
      proveedoresReady,
      propuestas,
      propuestasReady,
      emitirPropuesta,
      deletePropuesta,
      avisos,
      avisosReady,
      silenciarAviso,
      reactivarAviso,
      piezas,
      semanasInstagram,
      contenidoReady,
      guardarPieza,
      borrarPieza,
      guardarSemanaInstagram,
      refresh,
      addProject,
      updateProject,
      updateProjectStatus,
      deleteProject,
      updateDevelopment,
      updateInfrastructure,
      addTask,
      toggleTask,
      deleteTask,
      addInfraCost,
      deleteInfraCost,
      addPayment,
      updatePayment,
      deletePayment,
      addClient,
      updateClient,
      deleteClient,
      addNote,
      updateNote,
      deleteNote,
      convertNoteToProject,
      addAccount,
      updateAccount,
      deleteAccount,
      addMovement,
      updateMovement,
      deleteMovement,
      addFixedExpense,
      updateFixedExpense,
      deleteFixedExpense,
      addTicket,
      updateTicket,
      resolveTicket,
      reopenTicket,
      deleteTicket,
      addSeguimiento,
      updateSeguimiento,
      deleteSeguimiento,
      addFactura,
      updateFactura,
      deleteFactura,
      addProveedor,
      updateProveedor,
      deleteProveedor,
      addFacturaProveedor,
      updateFacturaProveedor,
      deleteFacturaProveedor,
      activateMaintenance,
      updateMaintenance,
      collectMaintenance,
      updateMaintenanceCharge,
      deleteMaintenanceCharge,
      cobrarMantenimiento,
      imputarPagoAlMes,
      pasarCobroDeMantenimiento,
    }),
    [
      loading,
      error,
      projects,
      clients,
      payments,
      notes,
      activity,
      tasks,
      maintenanceCharges,
      accounts,
      movements,
      fixedExpenses,
      tickets,
      seguimientos,
      facturas,
      proveedores,
      facturasProveedor,
      cajaReady,
      gastosReady,
      ticketsReady,
      seguimientosReady,
      facturasReady,
      periodosReady,
      proveedoresReady,
      propuestas,
      propuestasReady,
      emitirPropuesta,
      deletePropuesta,
      avisos,
      avisosReady,
      silenciarAviso,
      reactivarAviso,
      piezas,
      semanasInstagram,
      contenidoReady,
      guardarPieza,
      borrarPieza,
      guardarSemanaInstagram,
      refresh,
      addProject,
      updateProject,
      updateProjectStatus,
      deleteProject,
      updateDevelopment,
      updateInfrastructure,
      addTask,
      toggleTask,
      deleteTask,
      addInfraCost,
      deleteInfraCost,
      addPayment,
      updatePayment,
      deletePayment,
      addClient,
      updateClient,
      deleteClient,
      addNote,
      updateNote,
      deleteNote,
      convertNoteToProject,
      addAccount,
      updateAccount,
      deleteAccount,
      addMovement,
      updateMovement,
      deleteMovement,
      addFixedExpense,
      updateFixedExpense,
      deleteFixedExpense,
      addTicket,
      updateTicket,
      resolveTicket,
      reopenTicket,
      deleteTicket,
      addSeguimiento,
      updateSeguimiento,
      deleteSeguimiento,
      addFactura,
      updateFactura,
      deleteFactura,
      addProveedor,
      updateProveedor,
      deleteProveedor,
      addFacturaProveedor,
      updateFacturaProveedor,
      deleteFacturaProveedor,
      activateMaintenance,
      updateMaintenance,
      collectMaintenance,
      updateMaintenanceCharge,
      deleteMaintenanceCharge,
      cobrarMantenimiento,
      imputarPagoAlMes,
      pasarCobroDeMantenimiento,
    ],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
