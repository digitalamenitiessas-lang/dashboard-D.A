/**
 * La IA de los informes. Dos pedidos:
 *
 *   tipo 'informe' el informe completo, a partir del material
 *   tipo 'bloque'  un bloque: reescribe el que se manda, o arma uno nuevo
 *
 * No guarda nada: devuelve bloques y la pantalla decide. Así la propuesta
 * se puede mirar antes de pisar lo que ya estaba escrito.
 */

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { createClient } from '@/lib/supabase/server'
import { pedirJson, respuestaDeErrorIA } from '@/lib/ia/openrouter'
import type { Items } from '@/lib/relevamiento/datos'
import { armarInforme } from '@/lib/relevamiento/informe'
import {
  MODELO_INFORME,
  PEDIDO_GENERAL,
  SISTEMA_INFORME,
  esquemaBloque,
  esquemaInforme,
} from '@/lib/relevamiento/informes-ia'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const TOPE_MATERIAL = 400_000

const esquemaEntrada = z.object({
  id: z.uuid(),
  tipo: z.enum(['informe', 'bloque']),
  pedido: z.string().max(4000),
  bloque: esquemaBloque.nullable(),
})

const error = (status: number, codigo: string, mensaje: string) =>
  NextResponse.json({ codigo, error: mensaje }, { status })

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'sin_sesion', 'Se venció la sesión. Recargá la página.')

  const entrada = esquemaEntrada.safeParse(await req.json().catch(() => null))
  if (!entrada.success) return error(400, 'entrada', 'No se entendió el pedido.')
  const { id, tipo, pedido, bloque } = entrada.data
  if (tipo === 'bloque' && !pedido.trim()) return error(400, 'entrada', 'Escribí qué querés cambiar.')

  const [rel, filas] = await Promise.all([
    supabase.from('relevamientos').select('nombre, cliente').eq('id', id).maybeSingle(),
    supabase.from('relevamiento_items').select('clave, datos').eq('relevamiento_id', id),
  ])
  if (rel.error || filas.error) {
    console.error('[relevamiento/informe] base:', rel.error ?? filas.error)
    return error(500, 'base', 'No se pudo leer el relevamiento.')
  }
  if (!rel.data) return error(404, 'no_existe', 'El relevamiento ya no existe.')

  const items: Items = {}
  for (const f of filas.data ?? []) items[f.clave] = f.datos as Items[string]
  const material = armarInforme(rel.data.nombre, rel.data.cliente, items)
  if (tipo === 'informe' && material.length < 400) {
    return error(422, 'vacio', 'Todavía no hay material. Cargá respuestas o audios.')
  }

  const partes = [`# Material del relevamiento\n\n${material.slice(0, TOPE_MATERIAL)}`]
  if (bloque) partes.push(`# Bloque actual\n\n${JSON.stringify(bloque)}`)
  if (tipo === 'informe') {
    partes.push(`# Pedido\n\n${PEDIDO_GENERAL}${pedido.trim() ? `\n\nAdemás: ${pedido.trim()}` : ''}`)
  } else {
    partes.push(
      `# Pedido\n\n${
        bloque
          ? 'Devolvé el bloque actual con este cambio. Lo que el pedido no menciona queda igual, también las filas.'
          : 'Armá un solo bloque nuevo, con el tipo que mejor lo muestre.'
      }\n\n${pedido.trim()}`,
    )
  }

  try {
    const comun = { sistema: SISTEMA_INFORME, usuario: partes.join('\n\n'), modelo: MODELO_INFORME }
    const r =
      tipo === 'informe'
        ? await pedirJson({ ...comun, esquema: esquemaInforme, nombre: 'informe', maxTokens: 40000 })
        : await pedirJson({ ...comun, esquema: esquemaBloque, nombre: 'bloque', maxTokens: 8000 })
    console.log(`[relevamiento/informe] ${r.modelo} · ${r.uso.entrada} in / ${r.uso.salida} out`)
    return NextResponse.json({ bloques: 'bloques' in r.datos ? r.datos.bloques : [r.datos] })
  } catch (e) {
    return respuestaDeErrorIA(e, 'relevamiento/informe', 'armar el informe')
  }
}
