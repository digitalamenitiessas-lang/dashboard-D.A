'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SimpleSelect } from '@/components/shared/simple-select'
import { MoneyInput } from '@/components/shared/money-input'
import { AccountSelect } from '@/components/caja/account-select'
import { useStore } from '@/lib/store'
import {
  hasMaintenancePlan,
  mesesDeMantenimiento,
  nombreDelPeriodo,
  periodoDelCobro,
  type MesDeMantenimiento,
} from '@/lib/derive'
import { sugerenciaParaCobro, useCotizacion } from '@/lib/cotizacion'
import { MONEDA_DE_LA_PLATA, nombreMoneda } from '@/lib/monedas'
import { formatDate, formatMoney, todayIso } from '@/lib/format'
import {
  EnvioReciboField,
  despacharRecibo,
  useEnvioRecibo,
} from '@/components/mail/envio-recibo'
import type {
  Currency,
  MaintenanceCharge,
  Payment,
  PaymentMethod,
} from '@/lib/types'

/**
 * EL formulario para cobrar el mantenimiento (paso 32).
 *
 * Antes había tres caminos y cada uno dejaba la plata en un lugar distinto.
 * Ahora hay uno: se elige el proyecto y el MES que paga, y el cobro queda
 * como pago imputado a la factura de ese mes —que se crea si falta—. Así el
 * mes queda tapado en /mantenimientos, la factura cancelada, el cliente al
 * día, y el recibo sale del mismo lugar que cualquier otro cobro.
 *
 * El mismo diálogo sirve para ordenar lo que quedó cargado de antes:
 *   - `cobro-viejo`: un cobro del botón Cobrar viejo (`maintenance_charges`).
 *   - `pago-suelto`: un pago de mantenimiento cargado sin factura.
 * En esos dos casos la plata ya entró: sólo se elige el mes.
 */
export type OrigenDelCobro =
  | { tipo: 'nuevo'; projectId?: string }
  | { tipo: 'cobro-viejo'; charge: MaintenanceCharge }
  | { tipo: 'pago-suelto'; payment: Payment }

const methods: PaymentMethod[] = [
  'Transferencia',
  'Efectivo',
  'Tarjeta',
  'Mercado Pago',
  'Crypto',
  'PayPal',
]

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const dec = (n: number) => (Math.round(n * 100) / 100).toString()

export function CobrarMantenimientoDialog({
  origen,
  open,
  onOpenChange,
}: {
  origen: OrigenDelCobro
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const {
    projects,
    maintenanceCharges,
    facturas,
    payments,
    cobrarMantenimiento,
    imputarPagoAlMes,
    pasarCobroDeMantenimiento,
    clients,
    updateClient,
  } = useStore()

  // ---- De dónde sale la plata ------------------------------------------
  const existente =
    origen.tipo === 'cobro-viejo'
      ? {
          projectId: origen.charge.projectId,
          fecha: origen.charge.chargedOn,
          importe: origen.charge.amount,
          moneda: origen.charge.currency,
        }
      : origen.tipo === 'pago-suelto'
        ? {
            projectId: origen.payment.projectId,
            fecha: origen.payment.paidDate,
            importe: origen.payment.amount,
            moneda: origen.payment.currency,
          }
        : null

  const conPlan = React.useMemo(
    () =>
      projects
        .filter(
          (p) =>
            hasMaintenancePlan(p.maintenance) &&
            p.maintenance.status !== 'Cancelado',
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [projects],
  )

  const fijo =
    existente?.projectId ?? (origen.tipo === 'nuevo' ? origen.projectId : undefined)
  const [projectIdElegido, setProjectIdElegido] = React.useState('')
  const projectId = fijo ?? projectIdElegido
  const project = projects.find((p) => p.id === projectId)
  // Sólo un cobro nuevo ofrece mandar el recibo: ordenar uno viejo no es
  // un pago que el cliente acabe de hacer.
  const envio = useEnvioRecibo(
    origen.tipo === 'nuevo'
      ? (clients.find((c) => c.id === project?.clientId) ?? null)
      : null,
  )

  // ---- Qué mes paga ----------------------------------------------------
  // Al pasar un cobro viejo, ese cobro no cuenta: si no, el mes que hoy tapa
  // figuraría cobrado y no se podría elegir.
  const charges = React.useMemo(
    () =>
      origen.tipo === 'cobro-viejo'
        ? maintenanceCharges.filter((c) => c.id !== origen.charge.id)
        : maintenanceCharges,
    [maintenanceCharges, origen],
  )
  const meses = React.useMemo(
    () =>
      project
        ? mesesDeMantenimiento(project, charges, facturas, payments).filter(
            (m) => m.estado !== 'cobrado',
          )
        : [],
    [project, charges, facturas, payments],
  )

  const periodoPropuesto = React.useMemo(() => {
    if (!project || meses.length === 0) return ''
    if (existente) {
      const p = periodoDelCobro(project, charges, existente.fecha)
      if (p && meses.some((m) => m.periodo === p)) return p
    }
    return meses[0].periodo
  }, [project, meses, charges, existente])

  const [periodoElegido, setPeriodoElegido] = React.useState('')
  const periodo = meses.some((m) => m.periodo === periodoElegido)
    ? periodoElegido
    : periodoPropuesto
  const mes: MesDeMantenimiento | undefined = meses.find(
    (m) => m.periodo === periodo,
  )

  // ---- Cuánto entró ----------------------------------------------------
  const [fecha, setFecha] = React.useState(todayIso())
  // La plata entra siempre en pesos (lib/monedas.ts). Un cobro viejo que
  // entró en dólares conserva su moneda: es lo que pasó.
  const currency: Currency = existente?.moneda ?? MONEDA_DE_LA_PLATA

  // Cuánto salda del mes, cuando el acuerdo está en otra moneda (dólares).
  // Lo normal es que pague el mes entero, así que se propone eso.
  const otraMoneda = !!mes && currency !== mes.moneda
  const [saldaTxt, setSaldaTxt] = React.useState<string | null>(null)
  const salda = saldaTxt ?? (mes ? String(mes.saldo) : '')

  const cotizacion = useCotizacion()
  const sugerencia =
    otraMoneda && mes ? sugerenciaParaCobro(mes.moneda, currency, cotizacion) : null

  // El importe se propone: el saldo del mes, y si el mes está en dólares,
  // ese saldo al dólar del día.
  const [importeTxt, setImporteTxt] = React.useState<string | null>(null)
  const importe =
    existente !== null
      ? String(existente.importe)
      : (importeTxt ??
        (!mes
          ? ''
          : !otraMoneda
            ? String(mes.saldo)
            : sugerencia
              ? String(Math.round(mes.saldo * sugerencia.valor))
              : ''))
  const implicita =
    otraMoneda && Number(importe) > 0 && Number(salda) > 0
      ? Number(importe) / Number(salda)
      : null

  const [method, setMethod] = React.useState<PaymentMethod>('Transferencia')
  const [accountId, setAccountId] = React.useState('')
  const [receipt, setReceipt] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  // Cambiar el mes o la moneda vuelve a proponer los importes.
  function elegirMes(v: string) {
    setPeriodoElegido(v)
    setImporteTxt(null)
    setSaldaTxt(null)
  }
  function elegirProyecto(v: string) {
    setProjectIdElegido(v)
    setPeriodoElegido('')
    setImporteTxt(null)
    setSaldaTxt(null)
    setAccountId('')
  }

  const valid =
    !!project &&
    !!mes &&
    Number(importe) > 0 &&
    (!otraMoneda || Number(salda) > 0) &&
    (existente !== null || !!fecha)

  async function submit() {
    if (!valid || saving || !project || !mes) return
    setSaving(true)
    const aplicado = otraMoneda ? Number(salda) : null
    let ok = false
    if (origen.tipo === 'nuevo') {
      const nuevoId = await cobrarMantenimiento(project, mes, {
        amount: Number(importe),
        currency,
        appliedAmount: aplicado,
        paidDate: fecha,
        method,
        receipt: receipt.trim() || null,
        notes: '',
        accountId: accountId || null,
      })
      ok = !!nuevoId
      if (nuevoId) {
        void despacharRecibo(envio, { kind: 'payment', id: nuevoId }, updateClient)
      }
    } else if (origen.tipo === 'cobro-viejo') {
      ok = await pasarCobroDeMantenimiento(origen.charge, project, mes, aplicado)
    } else {
      ok = await imputarPagoAlMes(origen.payment, project, mes, aplicado)
    }
    setSaving(false)
    if (!ok) return // el store ya explicó el error con un toast rojo
    toast.success(
      origen.tipo === 'nuevo' ? 'Mantenimiento cobrado' : 'Cobro ordenado',
      {
        description: `${project.name} · ${nombreDelPeriodo(mes.periodo)}. ${envio.vaAMandar ? 'El recibo sale por mail.' : 'El recibo sale desde Cobros.'}`,
      },
    )
    onOpenChange(false)
  }

  const titulo =
    origen.tipo === 'nuevo' ? 'Cobrar mantenimiento' : 'Pasar el cobro a su mes'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            {origen.tipo === 'nuevo'
              ? 'Elegí el mes que paga: el cobro cancela su factura y el mes queda al día.'
              : 'Este cobro ya entró, pero no dice qué mes paga. Elegí el mes y queda imputado a su factura.'}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          {fijo ? (
            project ? (
              <p className="text-sm font-medium">{project.name}</p>
            ) : null
          ) : (
            <Field>
              <FieldLabel>Proyecto</FieldLabel>
              <SimpleSelect
                value={projectIdElegido}
                onValueChange={elegirProyecto}
                placeholder="Elegir proyecto con mantenimiento"
                options={conPlan.map((p) => ({ value: p.id, label: p.name }))}
              />
            </Field>
          )}

          {existente ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-muted-foreground">
              Entraron{' '}
              <span className="font-medium text-foreground">
                {formatMoney(existente.importe, existente.moneda)}
              </span>{' '}
              el {formatDate(existente.fecha)}.
            </p>
          ) : null}

          {project ? (
            <Field>
              <FieldLabel>Mes que paga</FieldLabel>
              {meses.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Este plan no tiene meses por cobrar.
                </p>
              ) : (
                <SimpleSelect
                  value={periodo}
                  onValueChange={elegirMes}
                  options={meses.map((m) => ({
                    value: m.periodo,
                    label: `${mayuscula(nombreDelPeriodo(m.periodo))} · ${
                      m.estado === 'adeudado' ? 'adeudado' : 'por cobrar'
                    } · ${formatMoney(m.saldo, m.moneda)}`,
                  }))}
                />
              )}
              {mes && !mes.factura ? (
                <p className="text-xs text-muted-foreground">
                  La factura de este mes se crea al guardar.
                </p>
              ) : null}
            </Field>
          ) : null}

          {project && mes && origen.tipo === 'nuevo' ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="cmm-fecha">Fecha de cobro</FieldLabel>
                  <Input
                    id="cmm-fecha"
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="cmm-importe">
                    Entraron ({nombreMoneda(currency)})
                  </FieldLabel>
                  <MoneyInput
                    id="cmm-importe"
                    value={importe}
                    onValueChange={setImporteTxt}
                    placeholder="0"
                  />
                </Field>
              </div>
            </>
          ) : null}

          {project && mes && otraMoneda ? (
            <div className="flex flex-col gap-2 rounded-xl border border-neon-blue/25 bg-neon-blue/[0.06] p-3">
              <Field>
                <FieldLabel htmlFor="cmm-salda">
                  Cuánto salda del mes ({mes.moneda})
                </FieldLabel>
                <MoneyInput
                  id="cmm-salda"
                  value={salda}
                  onValueChange={setSaldaTxt}
                  placeholder="0"
                />
              </Field>
              <p className="text-xs leading-relaxed text-muted-foreground text-pretty">
                El mes está pactado en {formatMoney(mes.saldo, mes.moneda)}.
                {sugerencia
                  ? ` Al dólar ${sugerencia.etiqueta} son ${formatMoney(Math.round(mes.saldo * sugerencia.valor), currency)}.`
                  : ' No hay cotización cargada: completá cuántos pesos entraron.'}{' '}
                Si lo pagó a otro valor, cambiá lo que entró; si pagó una parte,
                cambiá cuánto salda.
                {implicita
                  ? ` Queda tomado a ${dec(implicita)} ${currency} por ${mes.moneda}.`
                  : ''}
              </p>
            </div>
          ) : null}

          {project && mes && origen.tipo === 'nuevo' ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="cmm-medio">Medio de pago</FieldLabel>
                  <SimpleSelect
                    id="cmm-medio"
                    value={method}
                    onValueChange={(v) => setMethod(v as PaymentMethod)}
                    options={methods.map((m) => ({ value: m, label: m }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="cmm-cuenta">¿A qué cuenta entró?</FieldLabel>
                  <AccountSelect
                    id="cmm-cuenta"
                    value={accountId}
                    onValueChange={setAccountId}
                    currency={currency}
                    allowNone
                    noneLabel="Definir después"
                  />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="cmm-comprobante">
                  Comprobante (opcional)
                </FieldLabel>
                <Input
                  id="cmm-comprobante"
                  value={receipt}
                  onChange={(e) => setReceipt(e.target.value)}
                  placeholder="N° de operación o referencia"
                />
              </Field>
              {project ? <EnvioReciboField envio={envio} /> : null}
            </>
          ) : null}
        </FieldGroup>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} disabled={saving || !valid || !envio.nuevoValido}>
            {saving
              ? 'Guardando...'
              : origen.tipo === 'nuevo'
                ? 'Confirmar cobro'
                : 'Pasar al mes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
