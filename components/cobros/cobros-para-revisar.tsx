'use client'

import * as React from 'react'
import { ArrowRight, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  CobrarMantenimientoDialog,
  type OrigenDelCobro,
} from '@/components/mantenimientos/cobrar-mantenimiento-dialog'
import { useStore } from '@/lib/store'
import { pagosSueltosDeMantenimiento } from '@/lib/derive'
import { formatDate, formatMoneyWithCode } from '@/lib/format'

interface Pendiente {
  id: string
  projectId: string
  fecha: string
  amount: number
  currency: Parameters<typeof formatMoneyWithCode>[1]
  motivo: string
  origen: OrigenDelCobro
}

/**
 * Los cobros de mantenimiento que quedaron cargados de antes del paso 32 y
 * no dicen qué mes pagan: los del botón Cobrar viejo y los pagos cargados a
 * mano sin factura. Cada uno se pasa a su mes con el mismo formulario de
 * siempre. Cuando no queda ninguno, la sección desaparece.
 */
export function CobrosParaRevisar({ projectId }: { projectId?: string }) {
  const { projects, payments, maintenanceCharges } = useStore()
  const [origen, setOrigen] = React.useState<OrigenDelCobro | null>(null)

  const pendientes = React.useMemo<Pendiente[]>(() => {
    const viejos: Pendiente[] = maintenanceCharges.map((c) => ({
      id: `mnt-${c.id}`,
      projectId: c.projectId,
      fecha: c.chargedOn,
      amount: c.amount,
      currency: c.currency,
      motivo: 'Cobrado desde Mantenimientos: no cancela la factura del mes',
      origen: { tipo: 'cobro-viejo', charge: c },
    }))
    const sueltos: Pendiente[] = pagosSueltosDeMantenimiento(
      payments,
      projects,
    ).map((p) => ({
      id: `pay-${p.id}`,
      projectId: p.projectId as string,
      fecha: p.paidDate,
      amount: p.amount,
      currency: p.currency,
      motivo: 'Cargado como pago suelto: no dice qué mes paga',
      origen: { tipo: 'pago-suelto', payment: p },
    }))
    return [...viejos, ...sueltos]
      .filter((x) => !projectId || x.projectId === projectId)
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
  }, [maintenanceCharges, payments, projects, projectId])

  if (pendientes.length === 0) return null

  const nombre = (id: string) => projects.find((p) => p.id === id)?.name ?? '—'

  return (
    <section className="glass flex flex-col gap-3 rounded-2xl border border-amber-400/25 p-4">
      <header className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-300" />
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">
            Para revisar · {pendientes.length} cobro(s) de mantenimiento sin mes
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground text-pretty">
            La plata entró, pero no está imputada al mes que paga: el mes sigue
            figurando adeudado. Pasá cada uno a su mes. No cambia el importe, la
            fecha ni la cuenta, y si tenía recibo conserva el número.
          </p>
        </div>
      </header>
      <ul className="flex flex-col divide-y divide-white/5">
        {pendientes.map((x) => (
          <li
            key={x.id}
            className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-medium">
                {nombre(x.projectId)} ·{' '}
                <span className="tabular-nums">
                  {formatMoneyWithCode(x.amount, x.currency)}
                </span>{' '}
                <span className="font-normal text-muted-foreground">
                  · {formatDate(x.fecha)}
                </span>
              </span>
              <span className="text-xs text-muted-foreground">{x.motivo}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="self-start sm:self-auto"
              onClick={() => setOrigen(x.origen)}
            >
              Pasar a su mes
              <ArrowRight data-icon="inline-end" />
            </Button>
          </li>
        ))}
      </ul>

      {origen ? (
        <CobrarMantenimientoDialog
          key={
            origen.tipo === 'cobro-viejo'
              ? origen.charge.id
              : origen.tipo === 'pago-suelto'
                ? origen.payment.id
                : 'nuevo'
          }
          origen={origen}
          open={!!origen}
          onOpenChange={(o) => !o && setOrigen(null)}
        />
      ) : null}
    </section>
  )
}
