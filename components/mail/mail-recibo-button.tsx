'use client'

import * as React from 'react'
import { Mail, MailCheck, MailX } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import type { CobroDelRecibo } from '@/components/cobros/recibo-button'
import { precargarPdf } from '@/lib/recibo'
import { formatDate } from '@/lib/format'
import { useStore } from '@/lib/store'
import { mailsValidos } from '@/lib/mail/direcciones'
import {
  descripcionEnvio,
  mandarReciboPorMail,
  ultimoMailDelCobro,
  type MailEnviado,
} from '@/lib/mail/cliente'

/**
 * Manda (o reenvía) el recibo de un cobro por mail, al lado del botón que
 * lo descarga.
 *
 * Sólo se muestra si el cliente tiene mail: en una tabla, un botón
 * deshabilitado en cada fila es ruido. El ícono dice el estado: sobre
 * blanco, todavía no se mandó; con tilde, ya salió; con cruz, el último
 * intento falló. Reenviar pide confirmación, porque dos mails iguales le
 * llegan al cliente como un error nuestro.
 */
export function MailReciboButton({
  cobro,
  destinatario,
  ultimo,
  className,
}: {
  cobro: CobroDelRecibo
  destinatario: string
  /** El último mail de ESTE recibo, si hubo. */
  ultimo?: MailEnviado | null
  className?: string
}) {
  const [trabajando, setTrabajando] = React.useState(false)

  React.useEffect(() => {
    precargarPdf()
  }, [])

  async function mandar() {
    if (
      ultimo?.estado === 'enviado' &&
      !window.confirm(
        `Este recibo ya se mandó el ${formatDate(ultimo.createdAt)} a ${ultimo.destinatario}. ¿Mandarlo de nuevo a ${destinatario}?`,
      )
    ) {
      return
    }
    setTrabajando(true)
    const aviso = toast.loading('Mandando el recibo por mail...')
    const r = await mandarReciboPorMail(cobro)
    setTrabajando(false)
    if (r.ok) {
      toast.success('Recibo enviado por mail', { id: aviso, description: descripcionEnvio(r) })
    } else {
      toast.error('No se pudo mandar el recibo', { id: aviso, description: r.error })
    }
  }

  const enviado = ultimo?.estado === 'enviado'
  const fallo = ultimo?.estado === 'fallo'
  const titulo = enviado
    ? `Enviado el ${formatDate(ultimo!.createdAt)} a ${ultimo!.destinatario}${ultimo!.redirigidoA ? ' (prueba)' : ''}. Tocá para reenviar.`
    : fallo
      ? `Falló el último envío: ${ultimo!.error ?? 'sin detalle'}. Tocá para reintentar.`
      : `Mandar el recibo a ${destinatario}`

  return (
    <Button
      size="icon-sm"
      variant="ghost"
      disabled={trabajando}
      className={
        enviado
          ? `text-neon-green ${className ?? ''}`
          : fallo
            ? `text-destructive ${className ?? ''}`
            : className
      }
      aria-label={titulo}
      title={titulo}
      onClick={() => void mandar()}
    >
      {enviado ? <MailCheck /> : fallo ? <MailX /> : <Mail />}
    </Button>
  )
}

/**
 * El botón ya resuelto para una fila de cobro: busca el cliente (el de la
 * factura si la hay, si no el del proyecto, la misma regla que la base) y
 * el último envío de ese recibo en la lista que carga la página una vez.
 */
export function MailDelCobro({
  cobro,
  projectId,
  facturaId,
  mails,
}: {
  cobro: CobroDelRecibo
  projectId: string | null
  facturaId?: string | null
  mails: MailEnviado[]
}) {
  const { projects, clients, facturas } = useStore()
  const clienteId =
    (facturaId ? facturas.find((f) => f.id === facturaId)?.clienteId : null) ||
    projects.find((p) => p.id === projectId)?.clientId
  const para = mailsValidos(clients.find((c) => c.id === clienteId)?.email)
  if (!para) return null
  return (
    <MailReciboButton
      cobro={cobro}
      destinatario={para.join(', ')}
      ultimo={ultimoMailDelCobro(mails, cobro)}
    />
  )
}
