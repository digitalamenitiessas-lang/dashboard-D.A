/**
 * El asistente del relevamiento: contesta preguntas con todo lo cargado.
 *
 * La respuesta sale como texto a medida que se escribe. No guarda nada: la
 * charla vive en el navegador de quien pregunta.
 */

import { NextResponse } from 'next/server'

import { responderEnVivo, respuestaDeErrorIA } from '@/lib/ia/openrouter'
import {
  MODELO_ASISTENTE,
  SISTEMA_ASISTENTE,
  esquemaPedidoAsistente,
  materialDelAsistente,
} from '@/lib/relevamiento/asistente'
import type { Items } from '@/lib/relevamiento/datos'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const TOPE_MATERIAL = 600_000

const error = (status: number, codigo: string, mensaje: string) =>
  NextResponse.json({ codigo, error: mensaje }, { status })

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'sin_sesion', 'Se venció la sesión. Recargá la página.')

  const entrada = esquemaPedidoAsistente.safeParse(await req.json().catch(() => null))
  if (!entrada.success || entrada.data.mensajes.at(-1)?.rol !== 'usuario') {
    return error(400, 'entrada', 'No se entendió la pregunta.')
  }
  const { id, mensajes } = entrada.data

  const [rel, filas] = await Promise.all([
    supabase.from('relevamientos').select('nombre, cliente').eq('id', id).maybeSingle(),
    supabase.from('relevamiento_items').select('clave, datos').eq('relevamiento_id', id).order('clave'),
  ])
  if (rel.error || filas.error) {
    console.error('[relevamiento/asistente] base:', rel.error ?? filas.error)
    return error(500, 'base', 'No se pudo leer el relevamiento.')
  }
  if (!rel.data) return error(404, 'no_existe', 'El relevamiento ya no existe.')

  const items: Items = {}
  for (const f of filas.data ?? []) items[f.clave] = f.datos as Items[string]
  const material = materialDelAsistente(rel.data.nombre, rel.data.cliente, items)
  if (material.length > TOPE_MATERIAL) {
    console.warn(`[relevamiento/asistente] material recortado: ${material.length}`)
  }

  try {
    const cuerpo = await responderEnVivo({
      modelo: MODELO_ASISTENTE,
      sistema: SISTEMA_ASISTENTE,
      material: `# Material\n\n${material.slice(0, TOPE_MATERIAL)}`,
      mensajes: mensajes.map((m) => ({
        role: m.rol === 'usuario' ? ('user' as const) : ('assistant' as const),
        content: m.texto,
      })),
      senal: req.signal,
    })
    return new Response(cuerpo, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  } catch (e) {
    return respuestaDeErrorIA(e, 'relevamiento/asistente', 'responder')
  }
}
