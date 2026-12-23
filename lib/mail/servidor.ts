import 'server-only'

import { NextResponse } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'

import { esLector } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { enviarMail, mailConfigurado, type MailSaliente } from './enviar'

/**
 * Lo que comparten las rutas que mandan mails: quién puede, y cómo queda
 * registrado lo que salió.
 */

export const errorMail = (status: number, codigo: string, mensaje: string) =>
  NextResponse.json({ ok: false, codigo, error: mensaje }, { status })

/**
 * Sólo el equipo. Una cuenta de cliente (la que lee su informe) tiene
 * sesión válida y pasaría el `proxy.ts`, así que se la frena acá: no puede
 * usar el dashboard para mandar mails con nuestro nombre.
 */
export async function sesionDelEquipo(): Promise<
  { supabase: SupabaseClient; user: User } | NextResponse
> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return errorMail(401, 'sin_sesion', 'Se venció la sesión. Recargá la página.')
  if (esLector(user)) return errorMail(403, 'sin_permiso', 'Esta cuenta no puede mandar mails.')
  if (!mailConfigurado()) {
    return errorMail(
      503,
      'sin_configurar',
      'Falta configurar el envío de mails en el servidor (RESEND_API_KEY).',
    )
  }
  return { supabase, user }
}

export interface Registro {
  tipo: 'recibo' | 'recordatorio' | 'mensaje'
  clientId: string | null
  projectId: string | null
  reciboId?: string | null
}

/**
 * Manda y deja constancia, salga bien o mal. El renglón se escribe con la
 * sesión de quien tocó el botón, que es también quien figura como
 * `enviado_por`.
 *
 * Si el registro falla después de un envío que salió, el mail ya está en la
 * casilla del cliente: no se informa como error (eso invitaría a mandarlo de
 * nuevo), se devuelve el aviso aparte para que la pantalla lo muestre.
 */
export async function enviarYRegistrar(
  supabase: SupabaseClient,
  user: User,
  mail: MailSaliente,
  registro: Registro,
) {
  const resultado = await enviarMail(mail)

  const { error: errorRegistro } = await supabase.from('mails_enviados').insert({
    tipo: registro.tipo,
    client_id: registro.clientId,
    project_id: registro.projectId,
    recibo_id: registro.reciboId ?? null,
    destinatario: mail.para.join(', '),
    asunto: mail.asunto,
    cuerpo: mail.texto,
    adjunto: (mail.adjuntos ?? []).map((a) => a.nombre).join(', '),
    estado: resultado.ok ? 'enviado' : 'fallo',
    proveedor_id: resultado.ok ? resultado.id : null,
    error: resultado.ok ? null : resultado.error,
    redirigido_a: resultado.redirigidoA,
    enviado_por: user.email ?? '',
  })

  if (!resultado.ok) {
    return errorMail(502, 'no_salio', `No se pudo mandar el mail: ${resultado.error}`)
  }

  return NextResponse.json({
    ok: true,
    destinatario: mail.para.join(', '),
    redirigidoA: resultado.redirigidoA,
    avisoRegistro: errorRegistro
      ? `El mail salió, pero no quedó registrado: ${errorRegistro.message}`
      : null,
  })
}
