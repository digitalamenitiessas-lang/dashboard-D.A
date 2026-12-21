/**
 * «Analizar y planificar»: lee todo lo relevado (respuestas, registros y
 * transcripciones) y le pide a la IA problemas, requisitos, módulos y un
 * plan por etapas. Guarda el resultado en el item `plan` del relevamiento y
 * lo devuelve.
 *
 * Lee de la base, no de lo que tenga la pantalla: hay que esperar a que
 * diga «Guardado» antes de pedirlo.
 */

import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { pedirJson, respuestaDeErrorIA } from '@/lib/ia/openrouter'
import type { Items } from '@/lib/relevamiento/datos'
import { armarInforme } from '@/lib/relevamiento/informe'
import { SISTEMA_PLAN, esquemaPlan } from '@/lib/relevamiento/plan'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** ~100 mil tokens de material. Una visita de dos días entra holgada. */
const TOPE_MATERIAL = 400_000

const error = (status: number, codigo: string, mensaje: string) =>
  NextResponse.json({ codigo, error: mensaje }, { status })

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'sin_sesion', 'Se venció la sesión. Recargá la página.')

  let cuerpo: { id?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return error(400, 'entrada', 'No se entendió el pedido.')
  }
  const id = typeof cuerpo.id === 'string' ? cuerpo.id : ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) return error(400, 'entrada', 'Falta el relevamiento.')

  const [rel, filas] = await Promise.all([
    supabase.from('relevamientos').select('nombre, cliente').eq('id', id).maybeSingle(),
    supabase.from('relevamiento_items').select('clave, datos').eq('relevamiento_id', id),
  ])
  if (rel.error || filas.error) {
    console.error('[relevamiento/analizar] base:', rel.error ?? filas.error)
    return error(500, 'base', 'No se pudo leer el relevamiento.')
  }
  if (!rel.data) return error(404, 'no_existe', 'El relevamiento ya no existe.')

  const items: Items = {}
  for (const f of filas.data ?? []) {
    // El plan anterior no es material: analizarlo sería copiarse a sí mismo.
    if (f.clave !== 'plan') items[f.clave] = f.datos as Items[string]
  }
  const material = armarInforme(rel.data.nombre, rel.data.cliente, items)
  if (material.length < 400) {
    return error(422, 'vacio', 'Todavía no hay material para analizar. Cargá respuestas o audios.')
  }

  try {
    const { datos, uso, modelo } = await pedirJson({
      esquema: esquemaPlan,
      nombre: 'plan_relevamiento',
      sistema: SISTEMA_PLAN,
      usuario: `Este es el material del relevamiento:\n\n${material.slice(0, TOPE_MATERIAL)}`,
      maxTokens: 12000,
      temperatura: 0.3,
    })
    console.log(`[relevamiento/analizar] ${modelo} · ${uso.entrada} in / ${uso.salida} out`)

    const guardado = { plan: datos, generado: new Date().toISOString(), autor: user.email ?? '' }
    const { error: e } = await supabase
      .from('relevamiento_items')
      .upsert(
        { relevamiento_id: id, clave: 'plan', datos: guardado },
        { onConflict: 'relevamiento_id,clave' },
      )
    if (e) console.error('[relevamiento/analizar] guardar:', e.message)
    return NextResponse.json(guardado)
  } catch (e) {
    return respuestaDeErrorIA(e, 'relevamiento/analizar', 'analizar el relevamiento')
  }
}
