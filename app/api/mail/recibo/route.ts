/**
 * Le manda al cliente el recibo de un cobro, con el PDF adjunto.
 *
 * El PDF lo arma el navegador (el mismo que hoy se descarga o se comparte
 * por WhatsApp, ver `lib/recibo.ts`) y llega acá en base64. El servidor no
 * confía en la pantalla para lo demás: a quién va, el monto y el número los
 * lee de la base.
 */

import { NextResponse } from 'next/server'

import { mailsValidos } from '@/lib/mail/direcciones'
import { mailRecibo, numeroRecibo } from '@/lib/mail/plantillas'
import { enviarYRegistrar, errorMail, sesionDelEquipo } from '@/lib/mail/servidor'
import type { Currency } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Un recibo de una hoja pesa decenas de KB. Arriba de esto es otra cosa. */
const TOPE_PDF_BASE64 = 3_000_000

export async function POST(req: Request) {
  const sesion = await sesionDelEquipo()
  if (sesion instanceof NextResponse) return sesion
  const { supabase, user } = sesion

  let cuerpo: { reciboId?: unknown; pdfBase64?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return errorMail(400, 'pedido_invalido', 'El pedido no es JSON.')
  }
  const reciboId = typeof cuerpo.reciboId === 'string' ? cuerpo.reciboId : ''
  const pdf = typeof cuerpo.pdfBase64 === 'string' ? cuerpo.pdfBase64 : ''
  if (!reciboId || !pdf) {
    return errorMail(400, 'pedido_invalido', 'Falta el recibo o su PDF.')
  }
  if (pdf.length > TOPE_PDF_BASE64 || !/^[A-Za-z0-9+/]+=*$/.test(pdf)) {
    return errorMail(400, 'pdf_invalido', 'El PDF no es válido.')
  }
  // Que de verdad sea un PDF: "%PDF" en base64 empieza con "JVBER".
  if (!pdf.startsWith('JVBER')) {
    return errorMail(400, 'pdf_invalido', 'El archivo adjunto no es un PDF.')
  }

  const { data: recibo, error: errorRecibo } = await supabase
    .from('recibos')
    .select('id, numero, emitido_on, cliente_nombre, concepto, importe, moneda')
    .eq('id', reciboId)
    .maybeSingle()
  if (errorRecibo || !recibo) {
    return errorMail(404, 'sin_recibo', 'No existe ese recibo.')
  }

  const { data: duenio, error: errorDuenio } = await supabase
    .rpc('cliente_del_recibo', { p_recibo_id: reciboId })
    .maybeSingle<{ client_id: string | null; project_id: string | null }>()
  if (errorDuenio) {
    const falta = errorDuenio.code === 'PGRST202'
    return errorMail(
      500,
      falta ? 'falta_migracion' : 'error_base',
      falta ? 'Falta correr supabase/47_mails.sql.' : errorDuenio.message,
    )
  }
  if (!duenio?.client_id) {
    return errorMail(
      422,
      'sin_cliente',
      'Este cobro no tiene un cliente vinculado: no hay a quién mandarle el recibo.',
    )
  }

  const [{ data: cliente }, { data: proyecto }] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name, email, contact_person')
      .eq('id', duenio.client_id)
      .maybeSingle(),
    duenio.project_id
      ? supabase
          .from('projects')
          .select('contact_person')
          .eq('id', duenio.project_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const para = mailsValidos(cliente?.email)
  if (!cliente || !para) {
    return errorMail(
      422,
      'sin_mail',
      cliente?.email?.trim()
        ? `El mail de ${cliente.name} está mal escrito: ${cliente.email}`
        : `${cliente?.name ?? 'El cliente'} no tiene mail cargado.`,
    )
  }

  const armado = mailRecibo({
    numero: recibo.numero,
    emitidoOn: recibo.emitido_on,
    concepto: recibo.concepto,
    importe: Number(recibo.importe),
    moneda: recibo.moneda as Currency,
    contacto: cliente.contact_person || proyecto?.contact_person || '',
  })

  const nombreArchivo = `Recibo-${numeroRecibo(recibo.numero)}-${String(recibo.cliente_nombre).replace(/[^\p{L}\p{N}]+/gu, '-')}.pdf`

  return enviarYRegistrar(
    supabase,
    user,
    { para, ...armado, adjuntos: [{ nombre: nombreArchivo, base64: pdf }] },
    {
      tipo: 'recibo',
      clientId: cliente.id,
      projectId: duenio.project_id,
      reciboId: recibo.id,
    },
  )
}
