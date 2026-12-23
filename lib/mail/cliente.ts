'use client'

/**
 * La punta del navegador del envío de mails.
 *
 * El recibo se dibuja acá (es el mismo PDF que hoy se descarga) y se manda
 * al servidor, que es el único que tiene la clave de Resend. El registro de
 * lo que salió no pasa por `useStore`: se lee cuando una pantalla lo
 * muestra, como los recibos.
 */

import * as React from 'react'

import { emitirRecibo, type CobroDelRecibo } from '@/components/cobros/recibo-button'
import { construirReciboPdf } from '@/lib/recibo'
import { createClient } from '@/lib/supabase/client'

export type RespuestaMail =
  | { ok: true; destinatario: string; redirigidoA: string | null; avisoRegistro: string | null }
  | { ok: false; codigo: string; error: string }

/** Avisa a las pantallas que muestran el registro que hay uno nuevo. */
const EVENTO = 'da:mails-enviados'

async function postear(ruta: string, cuerpo: unknown): Promise<RespuestaMail> {
  try {
    const res = await fetch(ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    })
    const datos = (await res.json().catch(() => null)) as RespuestaMail | null
    if (!datos) {
      return { ok: false, codigo: 'respuesta_rara', error: `El servidor respondió ${res.status}.` }
    }
    return datos
  } catch (e) {
    return {
      ok: false,
      codigo: 'sin_conexion',
      error: e instanceof Error ? e.message : String(e),
    }
  } finally {
    window.dispatchEvent(new Event(EVENTO))
  }
}

function blobABase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader()
    lector.onload = () => {
      const url = String(lector.result)
      resolve(url.slice(url.indexOf(',') + 1))
    }
    lector.onerror = () => reject(lector.error)
    lector.readAsDataURL(blob)
  })
}

/** Emite el recibo del cobro (o toma el que ya tiene) y se lo manda al cliente. */
export async function mandarReciboPorMail(cobro: CobroDelRecibo): Promise<RespuestaMail> {
  let reciboId: string
  let pdfBase64: string
  try {
    const recibo = await emitirRecibo(cobro)
    reciboId = recibo.id
    pdfBase64 = await blobABase64(await construirReciboPdf(recibo))
  } catch (e) {
    return {
      ok: false,
      codigo: 'sin_recibo',
      error: e instanceof Error ? e.message : String(e),
    }
  }
  return postear('/api/mail/recibo', { reciboId, pdfBase64 })
}

export function mandarMensajePorMail(datos: {
  clientId: string
  projectId?: string | null
  asunto: string
  texto: string
  tipo: 'recordatorio' | 'mensaje'
}): Promise<RespuestaMail> {
  return postear('/api/mail/mensaje', datos)
}

/** El texto del toast cuando salió bien. */
export function descripcionEnvio(r: Extract<RespuestaMail, { ok: true }>): string {
  const base = r.redirigidoA
    ? `Prueba: fue a ${r.redirigidoA} en vez de ${r.destinatario}`
    : `Enviado a ${r.destinatario}`
  return r.avisoRegistro ? `${base}. ${r.avisoRegistro}` : base
}

// ---------------------------------------------------------------------
// El registro
// ---------------------------------------------------------------------

export interface MailEnviado {
  id: string
  tipo: 'recibo' | 'recordatorio' | 'mensaje'
  clientId: string | null
  projectId: string | null
  reciboId: string | null
  /** El cobro del recibo, para marcar la fila en Cobros. */
  paymentId: string | null
  maintenanceChargeId: string | null
  destinatario: string
  asunto: string
  cuerpo: string
  estado: 'enviado' | 'fallo'
  error: string | null
  redirigidoA: string | null
  enviadoPor: string
  createdAt: string
}

interface MailRow {
  id: string
  tipo: MailEnviado['tipo']
  client_id: string | null
  project_id: string | null
  recibo_id: string | null
  destinatario: string
  asunto: string
  cuerpo: string
  estado: MailEnviado['estado']
  error: string | null
  redirigido_a: string | null
  enviado_por: string
  created_at: string
  recibos: { payment_id: string | null; maintenance_charge_id: string | null } | null
}

/**
 * El registro de mails, del más nuevo al más viejo. Con `clientId`, sólo
 * los de ese cliente. `listo` es false mientras carga y también si falta la
 * migración 47: en ese caso las pantallas simplemente no muestran nada.
 */
export function useMailsEnviados(filtro?: { clientId?: string }) {
  const [mails, setMails] = React.useState<MailEnviado[]>([])
  const [listo, setListo] = React.useState(false)
  const clientId = filtro?.clientId

  React.useEffect(() => {
    let vivo = true
    const cargar = async () => {
      const supabase = createClient()
      let q = supabase
        .from('mails_enviados')
        .select(
          'id, tipo, client_id, project_id, recibo_id, destinatario, asunto, cuerpo, estado, error, redirigido_a, enviado_por, created_at, recibos(payment_id, maintenance_charge_id)',
        )
        .order('created_at', { ascending: false })
        .limit(500)
      if (clientId) q = q.eq('client_id', clientId)
      const { data, error } = await q
      if (!vivo) return
      if (error) {
        setListo(false)
        return
      }
      setMails(
        ((data ?? []) as unknown as MailRow[]).map((r) => ({
          id: r.id,
          tipo: r.tipo,
          clientId: r.client_id,
          projectId: r.project_id,
          reciboId: r.recibo_id,
          paymentId: r.recibos?.payment_id ?? null,
          maintenanceChargeId: r.recibos?.maintenance_charge_id ?? null,
          destinatario: r.destinatario,
          asunto: r.asunto,
          cuerpo: r.cuerpo,
          estado: r.estado,
          error: r.error,
          redirigidoA: r.redirigido_a,
          enviadoPor: r.enviado_por,
          createdAt: r.created_at,
        })),
      )
      setListo(true)
    }
    void cargar()
    window.addEventListener(EVENTO, cargar)
    return () => {
      vivo = false
      window.removeEventListener(EVENTO, cargar)
    }
  }, [clientId])

  return { mails, listo }
}

/** El último mail del recibo de ese cobro (la lista viene del más nuevo al más viejo). */
export function ultimoMailDelCobro(
  mails: MailEnviado[],
  cobro: CobroDelRecibo,
): MailEnviado | null {
  return (
    mails.find(
      (m) =>
        m.tipo === 'recibo' &&
        (cobro.kind === 'payment'
          ? m.paymentId === cobro.id
          : m.maintenanceChargeId === cobro.id),
    ) ?? null
  )
}
