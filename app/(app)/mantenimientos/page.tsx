'use client'

import * as React from 'react'
import Link from 'next/link'
import {
  CalendarClock,
  CircleCheck,
  CirclePause,
  History,
  Pencil,
  Plus,
  Repeat,
  TriangleAlert,
  Wrench,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusChip } from '@/components/shared/status-chip'
import { SectionCard } from '@/components/dashboard/section-card'
import { TodoList } from '@/components/proyectos/detail-parts'
import {
  ActivateMaintenanceDialog,
  EditMaintenanceChargeDialog,
  EditMaintenanceDialog,
} from '@/components/mantenimientos/maintenance-dialogs'
import { CobrarMantenimientoDialog } from '@/components/mantenimientos/cobrar-mantenimiento-dialog'
import { CobrosParaRevisar } from '@/components/cobros/cobros-para-revisar'
import { EditPaymentDialog } from '@/components/cobros/edit-payment-dialog'
import { WhatsappButton } from '@/components/shared/whatsapp-button'
import { ReciboButton } from '@/components/cobros/recibo-button'
import { MailDelCobro } from '@/components/mail/mail-recibo-button'
import { MensajeMailButton } from '@/components/mail/mensaje-mail-button'
import { useMailsEnviados } from '@/lib/mail/cliente'
import { mensajeMantenimientoVencido } from '@/lib/mensajes'
import { useStore } from '@/lib/store'
import {
  describirVentana,
  hasMaintenancePlan,
  maintenancePeriods,
  monthlyMaintenanceValue,
  nombreDelPeriodo,
} from '@/lib/derive'
import {
  daysUntil,
  formatDate,
  formatMoney,
  formatMoneyWithCode,
  relativeDays,
} from '@/lib/format'
import {
  formatMoneyByCurrency,
  isEmptyMoney,
  mergeMoney,
  sumByCurrency,
} from '@/lib/money'
import { cn } from '@/lib/utils'
import { usePesos } from '@/lib/use-pesos'
import type {
  Currency,
  MaintenanceCharge,
  Payment,
  PaymentMethod,
  Project,
} from '@/lib/types'

/**
 * Un cobro del plan, venga de donde venga: un pago imputado a la factura de
 * un mes (la forma de cobrar desde el paso 32) o un cobro viejo del botón
 * Cobrar, que todavía no se pasó a su mes.
 */
interface CobroDelPlan {
  id: string
  projectId: string
  fecha: string
  amount: number
  currency: Currency
  method: PaymentMethod | null
  receipt: string | null
  /** El mes que paga; null en un cobro viejo que todavía no dice cuál. */
  periodo: string | null
  payment: Payment | null
  charge: MaintenanceCharge | null
}

export default function MantenimientosPage() {
  const { dinero, enDolares } = usePesos()
  const { projects, clients, maintenanceCharges, facturas, payments } =
    useStore()
  const { mails } = useMailsEnviados()
  const [activateTarget, setActivateTarget] = React.useState<Project | null>(null)
  const [collectTarget, setCollectTarget] = React.useState<Project | null>(null)
  const [paymentTarget, setPaymentTarget] = React.useState<Payment | null>(null)
  const [newPlanOpen, setNewPlanOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<Project | null>(null)
  const [chargeTarget, setChargeTarget] =
    React.useState<MaintenanceCharge | null>(null)

  // `next` ya viene con la mora adentro: si hay períodos sin cobrar, el que
  // toca cobrar es el impago más viejo, no el del mes que viene.
  const active = projects
    .filter((p) => p.maintenance.status === 'Activo')
    .map((p) => ({
      project: p,
      ...maintenancePeriods(p, maintenanceCharges, facturas, payments),
    }))
    .sort((a, b) => (a.next ?? '9999').localeCompare(b.next ?? '9999'))

  /**
   * Planes cargados que hoy NO están cobrando: pausados y cancelados.
   *
   * Tienen que estar a la vista. Sin esta lista, pausar un plan lo hacía
   * desaparecer de todas las pantallas —con su importe y su historial
   * intactos pero invisibles— y no quedaba forma de volver a editarlo ni de
   * reactivarlo.
   */
  const parados = projects
    .filter((p) => hasMaintenancePlan(p.maintenance) && p.maintenance.status !== 'Activo')
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))

  // Proyectos implementados que podrían empezar a facturar y todavía no
  // tienen ningún plan cargado. Los que SÍ tienen uno pero está parado van
  // arriba, en su propia lista: ahí lo que corresponde es editarlo, no
  // cargarlo de cero encima del que ya existe.
  const eligible = projects.filter(
    (p) =>
      !hasMaintenancePlan(p.maintenance) &&
      (p.status === 'Implementado' || p.implementationDate !== null),
  )

  const projectName = React.useCallback(
    (id: string) => projects.find((p) => p.id === id)?.name ?? '—',
    [projects],
  )

  // Each plan bills in its own currency, so the MRR stays bucketed.
  const mrr = sumByCurrency(
    projects
      .map((p) => ({
        amount: monthlyMaintenanceValue(p),
        currency: p.maintenance.currency,
      }))
      .filter((m) => m.amount > 0),
  )
  const cobros = React.useMemo<CobroDelPlan[]>(() => {
    const periodoDe = new Map(
      facturas.filter((f) => f.periodo).map((f) => [f.id, f.periodo as string]),
    )
    const pagos: CobroDelPlan[] = payments
      .filter((p) => p.projectId && p.facturaId && periodoDe.has(p.facturaId))
      .map((p) => ({
        id: `pay-${p.id}`,
        projectId: p.projectId as string,
        fecha: p.paidDate,
        amount: p.amount,
        currency: p.currency,
        method: p.method,
        receipt: p.receipt,
        periodo: periodoDe.get(p.facturaId as string) ?? null,
        payment: p,
        charge: null,
      }))
    const viejos: CobroDelPlan[] = maintenanceCharges.map((c) => ({
      id: `mnt-${c.id}`,
      projectId: c.projectId,
      fecha: c.chargedOn,
      amount: c.amount,
      currency: c.currency,
      method: c.method,
      receipt: c.receipt,
      periodo: null,
      payment: null,
      charge: c,
    }))
    return [...pagos, ...viejos].sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [payments, facturas, maintenanceCharges])
  const collectedTotal = sumByCurrency(cobros)
  const chargesByProject = React.useMemo(() => {
    const grouped = new Map<string, CobroDelPlan[]>()
    for (const cobro of cobros) {
      const list = grouped.get(cobro.projectId)
      if (list) list.push(cobro)
      else grouped.set(cobro.projectId, [cobro])
    }
    return grouped
  }, [cobros])
  const abrirCobro = (cobro: CobroDelPlan) => {
    if (cobro.payment) setPaymentTarget(cobro.payment)
    else if (cobro.charge) setChargeTarget(cobro.charge)
  }
  const dueSoon = active.filter(
    ({ next, overdue }) =>
      overdue.length === 0 &&
      next &&
      (daysUntil(next) ?? 99) <= 7 &&
      (daysUntil(next) ?? 0) >= 0,
  ).length
  // Planes con al menos un período caído sin cobro que lo tape.
  const overdueCount = active.filter(({ overdue }) => overdue.length > 0).length
  const overdueTotal = mergeMoney(...active.map((a) => a.overdueTotal))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Mantenimientos"
        description="Planes recurrentes, próximos cobros y proyectos listos para activar."
      >
        <Button size="sm" onClick={() => setNewPlanOpen(true)}>
          <Plus data-icon="inline-start" />
          Activar mantenimiento
        </Button>
      </PageHeader>

      <CobrosParaRevisar />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Ingreso mensual recurrente"
          value={dinero(mrr)}
          hint={`Normalizado a valor mensual${enDolares(mrr)}`}
          icon={Repeat}
          accent="green"
        />
        <StatCard
          label="Planes activos"
          value={active.length}
          icon={Wrench}
          accent="violet"
        />
        <StatCard
          label="Por cobrar (7 días)"
          value={dueSoon}
          icon={CalendarClock}
          accent={dueSoon ? 'blue' : 'neutral'}
        />
        <StatCard
          label="Vencidos"
          value={overdueCount}
          hint={
            isEmptyMoney(overdueTotal)
              ? 'Sin cobros atrasados'
              : `${dinero(overdueTotal)} sin cobrar${enDolares(overdueTotal)}`
          }
          icon={TriangleAlert}
          accent={overdueCount ? 'red' : 'neutral'}
        />
      </div>

      <div>
        <h2 className="mb-3 font-display text-sm font-extrabold text-muted-foreground uppercase tracking-wide">
          Planes activos
        </h2>
        {active.length === 0 ? (
          <Empty className="glass rounded-2xl">
            <EmptyHeader>
              <EmptyTitle>Sin mantenimientos activos</EmptyTitle>
              <EmptyDescription>
                Activá un plan en los proyectos ya implementados para empezar a
                facturar de forma recurrente.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {active.map(({ project, next, overdue, overdueTotal }) => {
              const d = next ? daysUntil(next) : null
              const late = overdue.length > 0
              const soon = !late && d !== null && d >= 0 && d <= 7
              const m = project.maintenance
              const cliente = clients.find((c) => c.id === project.clientId)
              return (
                <section key={project.id} className="glass rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/proyectos/${project.id}`}
                        className="font-display text-base font-extrabold transition-colors hover:text-neon-green"
                      >
                        {project.name}
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatMoney(m.amount, m.currency)} ·{' '}
                        {m.frequency.toLowerCase()} · {describirVentana(m)}
                      </p>
                    </div>
                    <StatusChip status={project.status} />
                  </div>

                  <div
                    className={cn(
                      'mt-4 flex items-center justify-between gap-3 rounded-xl border p-3',
                      late
                        ? 'border-destructive/30 bg-destructive/10'
                        : soon
                          ? 'border-amber-400/25 bg-amber-400/10'
                          : 'border-white/5 bg-white/[0.02]',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground">
                        {late ? 'Cobro más viejo sin registrar' : 'Próximo cobro'}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">
                        {formatDate(next)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 text-xs font-medium',
                        late
                          ? 'text-red-300'
                          : soon
                            ? 'text-amber-300'
                            : 'text-muted-foreground',
                      )}
                    >
                      {next ? relativeDays(next) : '—'}
                    </span>
                  </div>

                  {late ? (
                    <div className="mt-2 flex flex-col items-start gap-1 rounded-xl border border-destructive/30 bg-destructive/10 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-red-300">
                        <TriangleAlert className="size-3.5 shrink-0" />
                        {overdue.length} período(s) sin cobrar
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-red-300">
                        {formatMoneyByCurrency(overdueTotal)}
                      </span>
                    </div>
                  ) : null}

                  <div className="mt-3">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">
                      Servicios incluidos
                    </p>
                    <TodoList items={m.services} empty="Sin servicios definidos" />
                  </div>

                  {(() => {
                    const history = chargesByProject.get(project.id) ?? []
                    if (history.length === 0) return null
                    return (
                      <div className="mt-3">
                        <p className="mb-1 text-xs font-medium text-muted-foreground">
                          Últimos cobros ({history.length})
                        </p>
                        <ul className="flex flex-col divide-y divide-white/5">
                          {history.slice(0, 3).map((cobro) => (
                            <li key={cobro.id}>
                              {/* Todo el renglón es el blanco: en el celular
                                  un ícono de lápiz de 24px al lado de un
                                  monto es imposible de acertar. */}
                              <button
                                type="button"
                                onClick={() => abrirCobro(cobro)}
                                aria-label={`Corregir el cobro del ${formatDate(cobro.fecha)} en ${project.name}`}
                                className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-2 text-xs transition-colors hover:bg-white/5"
                              >
                                <span className="text-muted-foreground tabular-nums">
                                  {cobro.periodo
                                    ? `${nombreDelPeriodo(cobro.periodo)} · `
                                    : 'Sin mes · '}
                                  {formatDate(cobro.fecha)}
                                  {cobro.method ? ` · ${cobro.method}` : ''}
                                </span>
                                <span className="shrink-0 font-medium tabular-nums">
                                  {formatMoney(cobro.amount, cobro.currency)}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })()}

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/5 pt-3">
                    <span className="text-xs text-muted-foreground">
                      Último cobro: {formatDate(m.lastCollectedDate)}
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {/* Sólo si está vencido: el reclamo se ofrece cuando hay
                          algo que reclamar. Un botón de WhatsApp en un plan al
                          día invita a molestar a un cliente que no debe nada. */}
                      {late && cliente?.phone ? (
                        <WhatsappButton
                          telefono={cliente.phone}
                          mensaje={mensajeMantenimientoVencido(
                            cliente.contactPerson || project.contactPerson,
                            project.name,
                            overdue.length,
                            overdue[0],
                            overdueTotal,
                          )}
                          label="Reclamar"
                        />
                      ) : null}
                      {late && cliente ? (
                        <MensajeMailButton
                          client={cliente}
                          projectId={project.id}
                          asunto={`Mantenimiento de ${project.name}`}
                          mensaje={mensajeMantenimientoVencido(
                            cliente.contactPerson || project.contactPerson,
                            project.name,
                            overdue.length,
                            overdue[0],
                            overdueTotal,
                          )}
                          label="Reclamar por mail"
                        />
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditTarget(project)}
                      >
                        <Pencil data-icon="inline-start" />
                        Editar
                      </Button>
                      <Button size="sm" onClick={() => setCollectTarget(project)}>
                        <CircleCheck data-icon="inline-start" />
                        Cobrar
                      </Button>
                    </div>
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </div>

      {parados.length > 0 ? (
        <SectionCard title="Planes pausados o cancelados" icon={CirclePause}>
          <ul className="flex flex-col divide-y divide-white/5">
            {parados.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <Link
                    href={`/proyectos/${p.id}`}
                    className="truncate text-sm font-medium transition-colors hover:text-neon-green"
                  >
                    {p.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {p.maintenance.status} ·{' '}
                    {formatMoney(p.maintenance.amount, p.maintenance.currency)} /{' '}
                    {p.maintenance.frequency.toLowerCase()}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEditTarget(p)}
                >
                  <Pencil data-icon="inline-start" />
                  Editar
                </Button>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      {eligible.length > 0 ? (
        <SectionCard title="Listos para activar mantenimiento" icon={Wrench}>
          <ul className="flex flex-col divide-y divide-white/5">
            {eligible.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <Link
                    href={`/proyectos/${p.id}`}
                    className="truncate text-sm font-medium transition-colors hover:text-neon-green"
                  >
                    {p.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Implementado {formatDate(p.implementationDate)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActivateTarget(p)}
                >
                  Activar
                </Button>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      {cobros.length > 0 ? (
        <SectionCard title="Historial de cobros" icon={History}>
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-white/5 pb-3">
            <span className="text-xs text-muted-foreground">
              {cobros.length} cobro(s) registrado(s)
            </span>
            <span className="text-sm font-semibold tabular-nums text-neon-green">
              {formatMoneyByCurrency(collectedTotal)}
            </span>
          </div>
          {/* Sin div extra: el scroll horizontal lo da Table. */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Proyecto</TableHead>
                <TableHead>Mes que paga</TableHead>
                <TableHead className="text-right">Importe</TableHead>
                <TableHead>Medio</TableHead>
                <TableHead nowrap={false}>Comprobante</TableHead>
                <TableHead stickyRight className="text-right">
                  Recibo
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cobros.map((cobro) => (
                <TableRow
                  key={cobro.id}
                  onClick={() => abrirCobro(cobro)}
                  className="cursor-pointer transition-colors hover:bg-white/5"
                >
                  <TableCell className="tabular-nums">
                    {formatDate(cobro.fecha)}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/proyectos/${cobro.projectId}`}
                      className="transition-colors hover:text-neon-green"
                    >
                      {projectName(cobro.projectId)}
                    </Link>
                  </TableCell>
                  <TableCell
                    className={cobro.periodo ? undefined : 'text-amber-300'}
                  >
                    {cobro.periodo
                      ? nombreDelPeriodo(cobro.periodo)
                      : 'Sin mes · ver «Para revisar»'}
                  </TableCell>
                  {/* Mismo motivo que en /cobros: el historial mezcla todos
                      los proyectos, así que el símbolo solo es ambiguo. */}
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatMoneyWithCode(cobro.amount, cobro.currency)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {cobro.method ?? '—'}
                  </TableCell>
                  {/* El comprobante es texto libre (links de Drive incluidos):
                      wrappea en vez de estirar la tabla. */}
                  <TableCell
                    nowrap={false}
                    className="max-w-56 break-words text-muted-foreground"
                  >
                    {cobro.receipt ?? '—'}
                  </TableCell>
                  {/* La fila entera abre «Corregir cobro»: el click del
                      recibo no tiene que llegar hasta ahí. */}
                  <TableCell stickyRight onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end gap-2">
                      <ReciboButton
                        cobro={
                          cobro.payment
                            ? { kind: 'payment', id: cobro.payment.id }
                            : { kind: 'maintenance', id: cobro.charge!.id }
                        }
                        concepto={`Mantenimiento · ${projectName(cobro.projectId)}`}
                      />
                      <MailDelCobro
                        cobro={
                          cobro.payment
                            ? { kind: 'payment', id: cobro.payment.id }
                            : { kind: 'maintenance', id: cobro.charge!.id }
                        }
                        projectId={cobro.projectId}
                        facturaId={cobro.payment?.facturaId}
                        mails={mails}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SectionCard>
      ) : null}

      {editTarget ? (
        <EditMaintenanceDialog
          key={editTarget.id}
          project={editTarget}
          open={!!editTarget}
          onOpenChange={(o) => !o && setEditTarget(null)}
        />
      ) : null}

      {chargeTarget ? (
        <EditMaintenanceChargeDialog
          key={chargeTarget.id}
          charge={chargeTarget}
          projectName={
            projects.find((p) => p.id === chargeTarget.projectId)?.name ??
            'Proyecto eliminado'
          }
          open={!!chargeTarget}
          onOpenChange={(o) => !o && setChargeTarget(null)}
        />
      ) : null}

      {newPlanOpen ? (
        <ActivateMaintenanceDialog
          open={newPlanOpen}
          onOpenChange={setNewPlanOpen}
        />
      ) : null}

      {activateTarget ? (
        <ActivateMaintenanceDialog
          project={activateTarget}
          open={!!activateTarget}
          onOpenChange={(o) => !o && setActivateTarget(null)}
        />
      ) : null}

      {collectTarget ? (
        <CobrarMantenimientoDialog
          key={collectTarget.id}
          origen={{ tipo: 'nuevo', projectId: collectTarget.id }}
          open={!!collectTarget}
          onOpenChange={(o) => !o && setCollectTarget(null)}
        />
      ) : null}

      {paymentTarget ? (
        <EditPaymentDialog
          key={paymentTarget.id}
          payment={paymentTarget}
          open={!!paymentTarget}
          onOpenChange={(o) => !o && setPaymentTarget(null)}
        />
      ) : null}
    </div>
  )
}
