/**
 * Subir un audio a un relevamiento, en partes.
 *
 *   POST ?subida=<uuid>&parte=<n>   cuerpo: bytes crudos de la parte n
 *   POST ?subida=<uuid>&fin=1       cuerpo: { id, nombre } → arranca la
 *                                   transcripción y responde enseguida
 *
 * Por qué en partes y no de una: el proxy de Next (proxy.ts) pasa por
 * todas las rutas y puede retener en memoria el cuerpo de cada pedido, con
 * un tope; una reunión grabada pesa decenas de MB y el servicio tiene 1 GB
 * de memoria. Partes de 3 MB pasan holgadas, y de paso una red
 * floja solo obliga a repetir la parte que se cortó.
 *
 * La transcripción corre después de responder (`after`): la pantalla se
 * entera del avance por la sincronización normal de los items.
 */

import { appendFile, stat, writeFile } from 'node:fs/promises'
import { NextResponse, after } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { rutaTemporal, transcribirAudio } from '@/lib/relevamiento/audio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const TOPE_PARTE = 5 * 1024 * 1024
const TOPE_TOTAL = 400 * 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const error = (status: number, codigo: string, mensaje: string) =>
  NextResponse.json({ codigo, error: mensaje }, { status })

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'sin_sesion', 'Se venció la sesión. Recargá la página.')

  const url = new URL(req.url)
  const subida = url.searchParams.get('subida') ?? ''
  // El uuid termina en el nombre de un archivo: se valida entero.
  if (!UUID.test(subida)) return error(400, 'entrada', 'Falta la subida.')
  const archivo = rutaTemporal(subida)

  /* ---- una parte ---- */
  if (!url.searchParams.has('fin')) {
    const parte = Number(url.searchParams.get('parte'))
    if (!Number.isInteger(parte) || parte < 0) return error(400, 'entrada', 'Falta la parte.')
    const bytes = Buffer.from(await req.arrayBuffer())
    if (!bytes.length || bytes.length > TOPE_PARTE) {
      return error(413, 'entrada', 'La parte está vacía o es demasiado grande.')
    }
    if (parte === 0) {
      await writeFile(archivo, bytes)
    } else {
      const actual = await stat(archivo).catch(() => null)
      if (!actual) return error(409, 'orden', 'Se perdió el comienzo del audio. Subilo de nuevo.')
      if (actual.size + bytes.length > TOPE_TOTAL) {
        return error(413, 'entrada', 'El audio supera los 400 MB.')
      }
      await appendFile(archivo, bytes)
    }
    return NextResponse.json({ ok: true })
  }

  /* ---- fin: arrancar la transcripción ---- */
  let cuerpo: { id?: unknown; nombre?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return error(400, 'entrada', 'No se entendió el pedido.')
  }
  const id = typeof cuerpo.id === 'string' ? cuerpo.id : ''
  if (!UUID.test(id)) return error(400, 'entrada', 'Falta el relevamiento.')
  const nombre =
    (typeof cuerpo.nombre === 'string' ? cuerpo.nombre.trim().slice(0, 120) : '') || 'Audio'
  if (!(await stat(archivo).catch(() => null))) {
    return error(409, 'orden', 'No llegó el audio. Subilo de nuevo.')
  }

  const { data: existe } = await supabase
    .from('relevamientos')
    .select('id')
    .eq('id', id)
    .maybeSingle()
  if (!existe) return error(404, 'no_existe', 'El relevamiento ya no existe.')

  const clave = `a:${subida}`
  const base = {
    nombre,
    autor: user.email ?? '',
    creado: new Date().toISOString(),
  }
  const { error: e } = await supabase
    .from('relevamiento_items')
    .upsert(
      { relevamiento_id: id, clave, datos: { ...base, estado: 'transcribiendo' } },
      { onConflict: 'relevamiento_id,clave' },
    )
  if (e) {
    console.error('[relevamiento/audio] base:', e.message)
    return error(500, 'base', 'No se pudo registrar el audio.')
  }

  after(() => transcribirAudio({ supabase, relevamientoId: id, clave, subida, base }))
  return NextResponse.json({ clave })
}
