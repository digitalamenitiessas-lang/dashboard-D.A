'use client'

import Link from 'next/link'
import {
  Activity,
  Bell,
  CircleAlert,
  CircleDollarSign,
  Clock,
  FolderKanban,
  Lightbulb,
  Megaphone,
  Ticket as TicketIcon,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusChip, TicketGradeChip } from '@/components/shared/status-chip'
import { SectionCard } from '@/components/dashboard/section-card'
import { FlujoMensual } from '@/components/dashboard/flujo-mensual'
import { Progress } from '@/components/ui/progress'
import { useStore } from '@/lib/store'
import type { Currency } from '@/lib/types'
import {
  buildAlerts,
  hasMaintenancePlan,
  isTicketOpen,
  maintenancePeriods,
  mesesDeMantenimiento,
  openTicketsByGrade,
  projectFinance,
  ticketAge,
  type AlertLevel,
} from '@/lib/derive'
import { asuntosSilenciados } from '@/lib/avisos'
import { accountBalances, totalByCurrency } from '@/lib/caja'
import { estadoFactura, saldoFactura } from '@/lib/facturas'
import { expenseEntries, monthRange, spentByCurrency } from '@/lib/gastos'
import {
  formatMoney,
  formatDate,
  relativeDays,
  daysUntil,
  todayIso,
} from '@/lib/format'
import {
  formatMoneyByCurrency,
  mergeMoney,
  subtractMoney,
  sumByCurrency,
} from '@/lib/money'
import { ACTIVE_STATUSES } from '@/lib/status'
import { seccionVisible } from '@/lib/nav'
import { aPesos } from '@/lib/monedas'
import { lugaresDeSemana, lunesDe } from '@/lib/contenido/datos'
import { usePesos } from '@/lib/use-pesos'
import { cn } from '@/lib/utils'

const alertDot: Record<AlertLevel, string> = {
  critical: 'bg-red-400',
  warning: 'bg-amber-300',
  info: 'bg-neon-blue',
}


const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** «noviembre», del día 1 de un mes. */
const nombreMes = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('es-AR', { month: 'long' })

/** Un día cualquiera del mes anterior a `iso` (el 15, para no caer en bordes). */
function diaDelMesAnterior(iso: string): string {
  const d = new Date(iso.slice(0, 7) + '-15T00:00:00')
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`
}

export default function DashboardPage() {
  const {
    projects,
    payments,
    notes,
    activity,
    tasks,
    maintenanceCharges,
    facturas,
    tickets,
    ticketsReady,
    accounts,
    movements,
    cajaReady,
    gastosReady,
    seguimientos,
    avisos,
    piezas,
    contenidoReady,
    loading,
  } = useStore()

  // Un solo número en pesos, al dólar de hoy (lib/monedas.ts).
  const { dolar, dinero, enDolares } = usePesos()

  const finances = projects.map((p) =>
    projectFinance(p, payments, maintenanceCharges, facturas),
  )
  const hoy = todayIso()

  // ---- Plata ----------------------------------------------------------
  // Lo que hay hoy: lo mismo que el «Disponible» de Caja.
  const disponible = totalByCurrency(
    accountBalances({ accounts, movements, payments, maintenanceCharges }).filter(
      (b) =>
        !b.account.archived &&
        b.account.kind !== 'Inversión' &&
        b.account.kind !== 'Retiros',
    ),
  )

  // Lo cobrado en un mes: pagos y cobros viejos de mantenimiento.
  const cobradoEn = (desde: string, hasta: string) =>
    sumByCurrency([
      ...payments.filter((p) => p.paidDate >= desde && p.paidDate <= hasta),
      ...maintenanceCharges.filter(
        (c) => c.chargedOn >= desde && c.chargedOn <= hasta,
      ),
    ])
  const mes = monthRange(hoy)
  const mesPasado = monthRange(diaDelMesAnterior(hoy))
  const cobradoMes = cobradoEn(mes.from, mes.to)
  const cobradoMesPasado = cobradoEn(mesPasado.from, mesPasado.to)
  const gastadoMes = spentByCurrency(
    expenseEntries({ movements, accounts }, mes),
  )
  const resultadoMes = subtractMoney(cobradoMes, gastadoMes)
  const resultadoNegativo = aPesos(resultadoMes, dolar).pesos < 0

  // Lo que los clientes deben de verdad, desde el día que se lo pide:
  //  - facturas sueltas o de desarrollo ya emitidas y sin cancelar;
  //  - cada mes de mantenimiento ya vencido y sin cobrar, TENGA O NO
  //    factura: la factura del mes recién se crea al cobrarlo, así que
  //    mirar sólo facturas dejaba afuera a quien todavía no pagó.
  // Lo de meses que todavía no llegaron no cuenta.
  interface Pendiente {
    amount: number
    currency: Currency
    vencida: boolean
  }
  const pendientes: Pendiente[] = []
  const conPlan = new Set<string>()
  for (const p of projects) {
    if (!hasMaintenancePlan(p.maintenance) || p.maintenance.status !== 'Activo')
      continue
    conPlan.add(p.id)
    for (const m of mesesDeMantenimiento(p, maintenanceCharges, facturas, payments)) {
      if (m.estado === 'cobrado' || m.emitidaOn > hoy || m.saldo <= 0) continue
      pendientes.push({
        amount: m.saldo,
        currency: m.moneda,
        vencida: m.estado === 'adeudado',
      })
    }
  }
  for (const f of facturas) {
    // Las de un mes de un plan vigente ya entraron arriba, como su mes.
    if (f.periodo && f.projectId && conPlan.has(f.projectId)) continue
    if (f.emitidaOn > hoy || estadoFactura(f, payments) === 'Cancelada') continue
    pendientes.push({
      amount: saldoFactura(f, payments),
      currency: f.moneda,
      vencida: (f.venceOn ?? f.emitidaOn) < hoy,
    })
  }
  const abiertas = pendientes
  const porCobrar = sumByCurrency(pendientes)
  const vencidas = pendientes.filter((p) => p.vencida)
  const totalVencido = sumByCurrency(vencidas)

  // Lo que falta cobrar de los desarrollos cotizados, facturado o no.
  const desarrolloPendiente = mergeMoney(
    ...finances.map((f) => f.pendingByCurrency),
  )

  // ---- Operación ------------------------------------------------------
  const active = projects.filter((p) => ACTIVE_STATUSES.includes(p.status)).length
  const blocked = projects.filter((p) => p.status === 'Bloqueado').length
  const delayed = projects.filter(
    (p) =>
      p.estimatedDelivery &&
      (daysUntil(p.estimatedDelivery) ?? 0) < 0 &&
      !['Implementado', 'En mantenimiento', 'Finalizado'].includes(p.status),
  ).length

  const planesActivos = projects.filter((p) => p.maintenance.status === 'Activo')
  const planesConDeuda = planesActivos.filter(
    (p) =>
      maintenancePeriods(p, maintenanceCharges, facturas, payments).overdue
        .length > 0,
  ).length

  const recentPayments = [...payments]
    .sort((a, b) => b.paidDate.localeCompare(a.paidDate))
    .slice(0, 4)

  const maintenanceDue = projects
    .flatMap((project) => {
      const { next, overdue, overdueTotal } = maintenancePeriods(
        project,
        maintenanceCharges,
        facturas,
        payments,
      )
      return next ? [{ project, next, overdue, overdueTotal }] : []
    })
    .sort((a, b) => a.next.localeCompare(b.next))
    .slice(0, 4)

  // Los abiertos ya vienen ordenados por grado desde el store: los cinco
  // primeros son, literalmente, lo más urgente que hay sin resolver.
  const verTickets = seccionVisible('/tickets')
  const verNotas = seccionVisible('/notas')
  const verContenido = seccionVisible('/contenido') && contenidoReady
  const openTickets = tickets.filter(isTicketOpen)
  const ticketsByGrade = openTicketsByGrade(tickets)
  const topTickets = openTickets.slice(0, 5)

  // Sin las silenciadas, igual que la campana y /alertas: si no, la pantalla
  // de inicio te muestra justo lo que pediste no ver más.
  const callados = asuntosSilenciados(avisos)
  const alerts = buildAlerts({
    projects,
    notes,
    tasks,
    maintenanceCharges,
    facturas,
    payments,
    tickets,
    seguimientos,
    piezas: !loading && contenidoReady && verContenido ? piezas : null,
  })
    .filter((a) => !callados.has(a.id))
    .slice(0, 5)

  // Instagram: cuántos lugares del ritmo de esta semana tienen pieza.
  const semanaIg = lugaresDeSemana(lunesDe(hoy), piezas)
  const igCubiertos = semanaIg.filter((l) => l.pieza).length
  const igPublicados = semanaIg.filter((l) => l.pieza?.estado === 'publicada').length
  const igFaltaHoy = semanaIg.some((l) => l.fecha === hoy && !l.pieza)

  const recentProjects = [...projects]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5)

  const recentNotes = [...notes]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4)

  const projectName = (id: string | null) =>
    projects.find((p) => p.id === id)?.name ?? '—'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description="Estado comercial, financiero, técnico y operativo de Digital Amenities."
      />

      {/* La plata: cuánto hay, cuánto entró, cuánto deben y cómo va el mes.
          Antes la primera era «Total cobrado» desde siempre, que al lado de
          Caja parecía no cerrar y no servía para decidir nada. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="En caja hoy"
          value={cajaReady ? dinero(disponible) : '—'}
          hint="Cajas, bancos y billeteras"
          icon={Wallet}
          accent="green"
        />
        <StatCard
          label="Cobrado este mes"
          value={dinero(cobradoMes)}
          hint={`${mayuscula(nombreMes(mesPasado.from))}: ${dinero(cobradoMesPasado)}`}
          icon={TrendingUp}
          accent="blue"
        />
        <StatCard
          label="Por cobrar"
          value={dinero(porCobrar)}
          hint={
            (vencidas.length === 0
              ? abiertas.length === 0
                ? 'Nadie debe nada'
                : `${abiertas.length} pendiente(s), ninguno vencido`
              : `${vencidas.length} vencido(s): ${dinero(totalVencido)}`) +
            enDolares(porCobrar)
          }
          icon={Clock}
          accent={vencidas.length > 0 ? 'red' : 'violet'}
        />
        <StatCard
          label="Resultado del mes"
          value={gastosReady ? dinero(resultadoMes) : '—'}
          hint={`Cobrado menos gastado (${dinero(gastadoMes)})`}
          icon={Activity}
          accent={resultadoNegativo ? 'red' : 'green'}
        />
      </div>

      {/* La operación: qué necesita atención. */}
      <div
        className={cn(
          'grid grid-cols-2 gap-3',
          // Una columna por tarjeta: tickets y contenido aparecen según la
          // sección esté a la vista.
          verTickets && verContenido
            ? 'lg:grid-cols-5'
            : verTickets || verContenido
              ? 'lg:grid-cols-4'
              : 'lg:grid-cols-3',
        )}
      >
        <StatCard
          label="Proyectos en curso"
          value={active}
          hint={
            delayed + blocked === 0
              ? 'Todos en fecha'
              : [
                  delayed ? `${delayed} demorado(s)` : null,
                  blocked ? `${blocked} bloqueado(s)` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
          }
          icon={FolderKanban}
          accent={delayed + blocked > 0 ? 'red' : 'neutral'}
        />
        <StatCard
          label="Mantenimientos"
          value={planesActivos.length}
          hint={
            planesConDeuda === 0
              ? 'Todos al día'
              : `${planesConDeuda} con cuotas vencidas`
          }
          icon={Wrench}
          accent={planesConDeuda > 0 ? 'red' : 'neutral'}
        />
        {verTickets && (
        <StatCard
          label="Tickets abiertos"
          value={ticketsReady ? openTickets.length : '—'}
          hint={
            ticketsByGrade[3] > 0
              ? `${ticketsByGrade[3]} urgente(s)`
              : 'Ninguno urgente'
          }
          icon={TicketIcon}
          accent={ticketsByGrade[3] > 0 ? 'red' : 'neutral'}
        />
        )}
        {verContenido && (
          <Link href="/contenido" className="contents">
            <StatCard
              label="Instagram esta semana"
              value={`${igCubiertos} de ${semanaIg.length}`}
              hint={
                igFaltaHoy
                  ? 'Hoy toca publicar y no hay nada'
                  : igCubiertos === semanaIg.length
                    ? `${igPublicados} publicada(s)`
                    : `Faltan ${semanaIg.length - igCubiertos} por preparar`
              }
              icon={Megaphone}
              accent={igFaltaHoy ? 'red' : igCubiertos === semanaIg.length ? 'green' : 'violet'}
            />
          </Link>
        )}
        <StatCard
          label="Desarrollos por cobrar"
          value={dinero(desarrolloPendiente)}
          hint={`De lo cotizado, facturado o no${enDolares(desarrolloPendiente)}`}
          icon={CircleDollarSign}
          accent="neutral"
        />
      </div>

      <FlujoMensual />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Latest payments */}
        <SectionCard title="Últimos cobros" icon={Wallet} href="/cobros">
          <ul className="flex flex-col gap-3">
            {recentPayments.length === 0 ? (
              <li className="text-sm text-muted-foreground">
                Todavía sin cobros registrados.
              </li>
            ) : (
              recentPayments.map((pay) => (
                <li key={pay.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{pay.concept}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {projectName(pay.projectId)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums text-neon-green">
                      {formatMoney(pay.amount, pay.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {relativeDays(pay.paidDate)}
                    </p>
                  </div>
                </li>
              ))
            )}
          </ul>
        </SectionCard>

        {/* Maintenance due */}
        <SectionCard title="Mantenimientos por cobrar" icon={Wrench} href="/mantenimientos">
          <ul className="flex flex-col gap-3">
            {maintenanceDue.length === 0 ? (
              <li className="text-sm text-muted-foreground">Sin mantenimientos activos.</li>
            ) : (
              maintenanceDue.map(({ project, next, overdue, overdueTotal }) => {
                const late = overdue.length > 0
                return (
                  <li key={project.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{project.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {late
                          ? `${overdue.length} sin cobrar desde ${formatDate(next)}`
                          : `${project.maintenance.frequency} · ${formatDate(next)}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={cn('text-sm font-semibold tabular-nums', late && 'text-red-300')}>
                        {late
                          ? formatMoneyByCurrency(overdueTotal)
                          : formatMoney(project.maintenance.amount, project.maintenance.currency)}
                      </p>
                      <p className={cn('text-xs', late ? 'text-red-300' : 'text-muted-foreground')}>
                        {relativeDays(next)}
                      </p>
                    </div>
                  </li>
                )
              })
            )}
          </ul>
        </SectionCard>

        {/* Alerts */}
        <SectionCard title="Alertas importantes" icon={Bell} href="/alertas">
          <ul className="flex flex-col gap-3">
            {alerts.length === 0 ? (
              <li className="text-sm text-muted-foreground">Todo en orden.</li>
            ) : (
              alerts.map((a) => (
                <li key={a.id} className="flex items-start gap-2.5">
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', alertDot[a.level])} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{a.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
                  </div>
                </li>
              ))
            )}
          </ul>
        </SectionCard>
      </div>

      {/* Dos columnas y no tres: con tres, «Proyectos» ocupa dos unidades y
          las otras dos tarjetas suman cuatro en una grilla de tres, así que
          la última caía sola con dos tercios de fila vacíos. Acá proyectos
          se lleva la fila entera y tickets y notas comparten la de abajo. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Recently updated projects */}
        <SectionCard
          title="Proyectos actualizados recientemente"
          icon={FolderKanban}
          href="/proyectos"
          className="lg:col-span-2"
        >
          <ul className="flex flex-col divide-y divide-white/5">
            {recentProjects.map((p) => {
              const fin = projectFinance(p, payments, maintenanceCharges, facturas)
              return (
                <li key={p.id}>
                  <Link
                    href={`/proyectos/${p.id}`}
                    className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-white/5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <StatusChip status={p.status} />
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <Progress value={p.development.progress} className="h-1.5 max-w-40" />
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {p.development.progress}%
                        </span>
                      </div>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="text-sm font-semibold tabular-nums">
                        {formatMoney(fin.collected, p.currency)}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        de {formatMoney(fin.quoted, p.currency)}
                      </p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </SectionCard>

        {/* Open tickets */}
        {verTickets && (
        <SectionCard title="Tickets para resolver" icon={TicketIcon} href="/tickets">
          {/* Sin la migración corrida `tickets` llega vacío, y un «no hay
              nada pendiente» sería una mentira tranquilizadora: lo que pasa
              es que la tabla no existe todavía. */}
          {!ticketsReady ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Falta correr{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">
                supabase/11_tickets.sql
              </code>
              .
            </p>
          ) : topTickets.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay reclamos ni pedidos pendientes.
            </p>
          ) : (
            <>
              <p className="mb-3 text-xs text-muted-foreground tabular-nums">
                {openTickets.length} abierto{openTickets.length === 1 ? '' : 's'}
                {ticketsByGrade[3] > 0
                  ? ` · ${ticketsByGrade[3]} urgente${ticketsByGrade[3] === 1 ? '' : 's'}`
                  : ''}
              </p>
              <ul className="flex flex-col gap-3">
                {topTickets.map((t) => {
                  const dias = ticketAge(t)
                  return (
                    <li
                      key={t.id}
                      className="rounded-xl border border-white/5 bg-white/[0.02] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate text-sm font-medium">
                          {t.title}
                        </p>
                        <TicketGradeChip grade={t.grade} short />
                      </div>
                      <p className="mt-2 truncate text-[11px] text-muted-foreground tabular-nums">
                        {projects.find((p) => p.id === t.projectId)?.name ?? '—'} ·{' '}
                        {dias === 0 ? 'hoy' : `hace ${dias} día(s)`}
                      </p>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </SectionCard>
        )}

        {/* Recent notes */}
        {verNotas && (
        <SectionCard title="Últimas notas" icon={Lightbulb} href="/notas">
          <ul className="flex flex-col gap-3">
            {recentNotes.map((n) => (
              <li key={n.id} className="rounded-xl border border-white/5 bg-white/[0.02] p-3">
                <p className="truncate text-sm font-medium">{n.title}</p>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{n.content}</p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {n.author} · {formatDate(n.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </SectionCard>
        )}
      </div>

      {/* Activity feed */}
      <SectionCard title="Historial de actividad" icon={Activity}>
        <ul className="flex flex-col gap-3">
          {activity.slice(0, 8).map((a) => (
            <li key={a.id} className="flex items-center gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/5">
                <CircleAlert className="size-3.5 text-muted-foreground" />
              </span>
              <p className="min-w-0 flex-1 truncate text-sm">{a.message}</p>
              <span className="shrink-0 text-xs text-muted-foreground">{formatDate(a.date)}</span>
            </li>
          ))}
        </ul>
      </SectionCard>
    </div>
  )
}
