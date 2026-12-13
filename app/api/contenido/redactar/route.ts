/**
 * «Redactar con IA»: escribe el texto, las pantallas o el guion de una
 * pieza según su formato.
 *
 * La pieza se lee de la base (con la sesión de quien pide), así que la
 * pantalla tiene que guardar antes de pedir. No guarda nada: devuelve la
 * redacción y la pantalla la pone en el editor para revisar.
 */

import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { respuestaDeErrorIA } from '@/lib/ia/openrouter'
import { redactarPieza } from '@/lib/contenido/ia'
import { aPieza } from '@/lib/contenido/datos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const TOPE_INDICACION = 1000

const error = (status: number, codigo: string, mensaje: string) =>
  NextResponse.json({ codigo, error: mensaje }, { status })

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'sin_sesion', 'Se venció la sesión. Recargá la página.')

  let cuerpo: { id?: unknown; indicacion?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return error(400, 'entrada', 'No se entendió el pedido.')
  }
  const id = typeof cuerpo.id === 'string' ? cuerpo.id : ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) return error(400, 'entrada', 'Falta la pieza.')
  const indicacion =
    typeof cuerpo.indicacion === 'string' ? cuerpo.indicacion.trim().slice(0, TOPE_INDICACION) : ''

  const [pz, pub] = await Promise.all([
    supabase.from('contenido_piezas').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('contenido_piezas')
      .select('*')
      .eq('estado', 'publicada')
      .neq('id', id)
      .order('fecha', { ascending: false })
      .limit(8),
  ])
  if (pz.error || pub.error) {
    console.error('[contenido/redactar] base:', pz.error ?? pub.error)
    return error(500, 'base', 'No se pudo leer la pieza.')
  }
  if (!pz.data) return error(404, 'no_existe', 'La pieza ya no existe.')
  const pieza = aPieza(pz.data)

  try {
    const { datos, uso, modelo } = await redactarPieza({
      pieza,
      publicadasRecientes: (pub.data ?? []).map(aPieza),
      indicacion,
    })
    console.log(
      `[contenido/redactar] ${modelo} · ${uso.entrada} in / ${uso.salida} out · ${pieza.formato}`,
    )

    // Lo que no corresponde al formato se vacía acá, aunque el modelo lo
    // haya completado: las historias no llevan texto de post y el reel no
    // lleva placas.
    const redaccion = {
      texto: pieza.formato === 'historias' ? '' : datos.texto.trim(),
      pantallas:
        pieza.formato === 'reel'
          ? []
          : datos.pantallas
              .map((p) => ({ ...p, texto: p.texto.trim(), detalle: p.sticker ? p.detalle.trim() : '' }))
              .filter((p) => p.texto || p.sticker),
      guion: pieza.formato === 'reel' ? datos.guion.trim() : '',
    }
    return NextResponse.json({ redaccion, uso })
  } catch (e) {
    return respuestaDeErrorIA(e, 'contenido/redactar', 'redactar la pieza')
  }
}
