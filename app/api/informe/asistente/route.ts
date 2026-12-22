/**
 * El asistente de una cuenta de cliente. Contesta SOLO con el informe que esa
 * persona ya ve: el material sale de `informe_compartido()` con su propia
 * sesión, así que lo interno y el relevamiento crudo no llegan ni al modelo.
 */

import { NextResponse } from 'next/server'

import { esLector, needsPasswordChange } from '@/lib/auth'
import { responderEnVivo, respuestaDeErrorIA } from '@/lib/ia/openrouter'
import {
  MODELO_ASISTENTE,
  SISTEMA_ASISTENTE_LECTOR,
  bloquesComoTexto,
  esquemaMensajes,
} from '@/lib/relevamiento/asistente'
import { leerCompartido } from '@/lib/relevamiento/compartido'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Lo paga Digital Amenities y lo usa alguien de afuera: lleva tope. */
const TOPE_POR_DIA = 60
const TOPE_CHARLA = 40_000
const usos = new Map<string, { dia: string; cantidad: number }>()

const error = (status: number, codigo: string, mensaje: string) =>
  NextResponse.json({ codigo, error: mensaje }, { status })

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'sin_sesion', 'Se venció la sesión. Recargá la página.')
  if (!esLector(user) || needsPasswordChange(user)) return error(403, 'sin_permiso', 'Esta cuenta no puede usar este chat.')

  const entrada = esquemaMensajes.safeParse(((await req.json().catch(() => null)) as { mensajes?: unknown } | null)?.mensajes)
  if (!entrada.success || entrada.data.at(-1)?.rol !== 'usuario') {
    return error(400, 'entrada', 'No se entendió la pregunta.')
  }
  // Lo más viejo de la charla se descarta hasta que entra en el tope.
  const mensajes = [...entrada.data]
  const largo = () => mensajes.reduce((n, m) => n + m.texto.length, 0)
  while (mensajes.length > 1 && (largo() > TOPE_CHARLA || mensajes[0].rol !== 'usuario')) mensajes.shift()

  const informe = await leerCompartido(supabase)
  if (!informe?.bloques.length) return error(404, 'no_existe', 'El informe no está disponible en este momento.')

  const dia = new Date().toISOString().slice(0, 10)
  const uso = usos.get(user.id)
  const cantidad = uso?.dia === dia ? uso.cantidad : 0
  if (cantidad >= TOPE_POR_DIA) {
    return error(429, 'tope', 'Llegaste al máximo de preguntas por hoy. Podés dejar una observación en el informe.')
  }
  usos.set(user.id, { dia, cantidad: cantidad + 1 })

  try {
    const cuerpo = await responderEnVivo({
      modelo: MODELO_ASISTENTE,
      sistema: SISTEMA_ASISTENTE_LECTOR,
      material: `# Informe: ${informe.nombre}\n\n${bloquesComoTexto(informe.bloques, true)}`,
      mensajes: mensajes.map((m) => ({
        role: m.rol === 'usuario' ? ('user' as const) : ('assistant' as const),
        content: m.texto,
      })),
      maxTokens: 2000,
      senal: req.signal,
    })
    return new Response(cuerpo, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  } catch (e) {
    return respuestaDeErrorIA(e, 'informe/asistente', 'responder')
  }
}
