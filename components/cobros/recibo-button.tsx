'use client'

import * as React from 'react'
import { ReceiptText } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { entregarRecibo, numeroFormateado, precargarPdf, type Recibo } from '@/lib/recibo'

/**
 * Emite el recibo de un cobro y lo entrega: hoja de compartir en el
 * celular, descarga en la computadora.
 *
 * No pasa por `useStore` a propósito. Un recibo no es estado de la app —
 * nadie lo lista ni lo filtra desde acá— sino un documento que se genera
 * y se va. Meterlo en el store obligaría a cargar la tabla entera en cada
 * arranque para algo que se usa una vez por cobro.
 *
 * La emisión la hace la base y no este componente: `emitir_recibo()` para
 * un pago y `emitir_recibo_mantenimiento()` para un cobro de
 * mantenimiento (paso 30). Así el número correlativo y la foto de los
 * importes salen de un solo lugar, y dos personas tocando el botón a la
 * vez no se pisan. Las dos son idempotentes por cobro: si ya tiene
 * recibo, devuelven el que hay.
 */

/** La fila de `recibos` como la devuelve PostgREST. */
interface ReciboRow {
  id: string
  numero: number
  payment_id: string | null
  maintenance_charge_id?: string | null
  emitido_on: string
  cliente_nombre: string
  concepto: string
  importe: number | string
  moneda: Recibo['moneda']
  importe_saldado: number | string | null
  moneda_saldada: Recibo['moneda'] | null
  cotizacion: number | string | null
  factura_numero: string
  notas: string
}

const num = (v: number | string | null) => (v === null ? null : Number(v))

function mapRecibo(r: ReciboRow): Recibo {
  return {
    id: r.id,
    numero: r.numero,
    paymentId: r.payment_id,
    maintenanceChargeId: r.maintenance_charge_id ?? null,
    emitidoOn: r.emitido_on,
    clienteNombre: r.cliente_nombre,
    concepto: r.concepto,
    importe: Number(r.importe),
    moneda: r.moneda,
    importeSaldado: num(r.importe_saldado),
    monedaSaldada: r.moneda_saldada,
    cotizacion: num(r.cotizacion),
    facturaNumero: r.factura_numero,
    notas: r.notas,
  }
}

/** De qué cobro sale el recibo: un pago o un cobro de mantenimiento. */
export type CobroDelRecibo =
  | { kind: 'payment'; id: string }
  | { kind: 'maintenance'; id: string }

/** Un fallo al emitir, distinto de un fallo al dibujar el PDF. */
export class ErrorRecibo extends Error {}

/**
 * Emite (o recupera, si ya existe) el recibo de un cobro. La usan el botón
 * de recibo y el envío por mail, que tienen que mandar el mismo papel.
 */
export async function emitirRecibo(cobro: CobroDelRecibo): Promise<Recibo> {
  const supabase = createClient()
  const { data, error } = await (cobro.kind === 'payment'
    ? supabase.rpc('emitir_recibo', { p_payment_id: cobro.id })
    : supabase.rpc('emitir_recibo_mantenimiento', { p_charge_id: cobro.id })
  ).single<ReciboRow>()

  if (error || !data) {
    // Sin el paso 30 la función de mantenimiento no existe: que se
    // entienda qué falta en vez de mostrar el error crudo de PostgREST.
    const falta =
      cobro.kind === 'maintenance' && error?.code === 'PGRST202'
        ? 'Falta correr supabase/30_recibos_de_mantenimiento.sql.'
        : null
    throw new ErrorRecibo(
      falta ?? error?.message ?? 'La base no devolvió el comprobante.',
    )
  }
  return mapRecibo(data)
}

export function ReciboButton({
  cobro,
  concepto,
  className,
}: {
  cobro: CobroDelRecibo
  /** Sólo para la etiqueta accesible: «Recibo de …». */
  concepto: string
  className?: string
}) {
  const [trabajando, setTrabajando] = React.useState(false)

  // jsPDF pesa, y `navigator.share` exige el gesto del usuario: si el
  // import se resolviera recién en el click, Safari lo tomaría como una
  // llamada fuera del gesto y no abriría la hoja de compartir. Se
  // precarga al montar para que el click llegue entero.
  React.useEffect(() => {
    precargarPdf()
  }, [])

  async function emitir() {
    setTrabajando(true)
    try {
      const recibo = await emitirRecibo(cobro)
      const destino = await entregarRecibo(recibo)

      if (destino === 'cancelado') return
      toast.success(`Recibo N° ${numeroFormateado(recibo.numero)}`, {
        description:
          destino === 'compartido' ? 'Listo para mandar' : 'Descargado en tu equipo',
      })
    } catch (e) {
      if (e instanceof ErrorRecibo) {
        toast.error('No se pudo emitir el recibo', { description: e.message })
        return
      }
      toast.error('No se pudo generar el PDF', {
        description: e instanceof Error ? e.message : String(e),
      })
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <Button
      size="icon-sm"
      variant="ghost"
      disabled={trabajando}
      className={className}
      aria-label={`Emitir recibo de ${concepto}`}
      title="Emitir recibo"
      onClick={() => void emitir()}
    >
      <ReceiptText />
    </Button>
  )
}
