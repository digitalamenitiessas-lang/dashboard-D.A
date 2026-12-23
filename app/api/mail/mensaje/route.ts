/**
 * Le manda al cliente un mensaje escrito en la pantalla: un recordatorio de
 * pago o lo que haga falta.
 *
 * El texto viene armado de `lib/mensajes.ts` (los mismos de WhatsApp) y la
 * persona lo revisa, y si quiere lo edita, antes de tocar «Mandar». Nada de
 * esto sale solo: a quién va lo decide la ficha del cliente, no la pantalla.
 */

import { NextResponse } from 'next/server'

import { mailsValidos } from '@/lib/mail/direcciones'
import { mailMensaje } from '@/lib/mail/plantillas'
import { enviarYRegistrar, errorMail, sesionDelEquipo } from '@/lib/mail/servidor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TIPOS = ['recordatorio', 'mensaje'] as const
type Tipo = (typeof TIPOS)[number]

export async function POST(req: Request) {
  const sesion = await sesionDelEquipo()
  if (sesion instanceof NextResponse) return sesion
  const { supabase, user } = sesion

  let cuerpo: Record<string, unknown>
  try {
    cuerpo = await req.json()
  } catch {
    return errorMail(400, 'pedido_invalido', 'El pedido no es JSON.')
  }

  const clientId = typeof cuerpo.clientId === 'string' ? cuerpo.clientId : ''
  const projectId = typeof cuerpo.projectId === 'string' ? cuerpo.projectId : null
  const asunto = typeof cuerpo.asunto === 'string' ? cuerpo.asunto.trim() : ''
  const texto = typeof cuerpo.texto === 'string' ? cuerpo.texto.trim() : ''
  const tipo: Tipo = TIPOS.includes(cuerpo.tipo as Tipo) ? (cuerpo.tipo as Tipo) : 'mensaje'

  if (!clientId) return errorMail(400, 'pedido_invalido', 'Falta el cliente.')
  if (asunto.length < 3 || asunto.length > 200) {
    return errorMail(400, 'asunto_invalido', 'El asunto tiene que tener entre 3 y 200 caracteres.')
  }
  if (texto.length < 10 || texto.length > 5000) {
    return errorMail(400, 'texto_invalido', 'El mensaje tiene que tener entre 10 y 5000 caracteres.')
  }

  const { data: cliente } = await supabase
    .from('clients')
    .select('id, name, email')
    .eq('id', clientId)
    .maybeSingle()
  if (!cliente) return errorMail(404, 'sin_cliente', 'No existe ese cliente.')

  const para = mailsValidos(cliente.email)
  if (!para) {
    return errorMail(
      422,
      'sin_mail',
      cliente.email?.trim()
        ? `El mail de ${cliente.name} está mal escrito: ${cliente.email}`
        : `${cliente.name} no tiene mail cargado.`,
    )
  }

  return enviarYRegistrar(
    supabase,
    user,
    { para, ...mailMensaje(asunto, texto) },
    { tipo, clientId: cliente.id, projectId },
  )
}
