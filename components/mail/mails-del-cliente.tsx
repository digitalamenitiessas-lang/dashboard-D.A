'use client'

import * as React from 'react'
import { Mail } from 'lucide-react'

import { DetailCard } from '@/components/proyectos/detail-parts'
import { useMailsEnviados, type MailEnviado } from '@/lib/mail/cliente'
import { formatDate } from '@/lib/format'

const TIPO: Record<MailEnviado['tipo'], string> = {
  recibo: 'Recibo',
  recordatorio: 'Recordatorio',
  mensaje: 'Mensaje',
}

const hora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

/**
 * Lo que se le mandó por mail a este cliente, del más nuevo al más viejo.
 * Tocar un renglón muestra el texto tal como salió: es la respuesta a «a
 * mí nunca me llegó» o «me dijeron otro monto».
 */
export function MailsDelCliente({ clientId }: { clientId: string }) {
  const { mails, listo } = useMailsEnviados({ clientId })
  const [abierto, setAbierto] = React.useState<string | null>(null)

  // Sin la migración 47 la tabla no existe: no se muestra nada en vez de
  // una tarjeta con un error que no se puede resolver desde acá.
  if (!listo) return null

  return (
    <DetailCard title={`Mails enviados (${mails.length})`} icon={Mail}>
      {mails.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground text-pretty">
          Todavía no se le mandó ningún mail. Los recibos salen solos al
          registrar un cobro si tiene mail cargado.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-white/5">
          {mails.map((m) => (
            <li key={m.id} className="py-2.5">
              <button
                type="button"
                className="flex w-full items-start justify-between gap-3 text-left"
                onClick={() => setAbierto(abierto === m.id ? null : m.id)}
                aria-expanded={abierto === m.id}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{m.asunto}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {TIPO[m.tipo]} · a {m.destinatario}
                    {m.redirigidoA ? ` · PRUEBA (fue a ${m.redirigidoA})` : ''}
                    {m.enviadoPor ? ` · por ${m.enviadoPor}` : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={
                      m.estado === 'enviado'
                        ? 'text-xs font-medium text-neon-green'
                        : 'text-xs font-medium text-destructive'
                    }
                  >
                    {m.estado === 'enviado' ? 'Enviado' : 'Falló'}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatDate(m.createdAt)} {hora(m.createdAt)}
                  </p>
                </div>
              </button>
              {abierto === m.id ? (
                <div className="mt-2 rounded-xl border border-white/5 bg-white/[0.02] p-3 text-xs leading-relaxed text-muted-foreground">
                  {m.error ? (
                    <p className="mb-2 text-destructive">Error: {m.error}</p>
                  ) : null}
                  <p className="whitespace-pre-wrap text-pretty">{m.cuerpo}</p>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </DetailCard>
  )
}
