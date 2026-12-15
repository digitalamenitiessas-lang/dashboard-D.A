/**
 * Dibuja una placa o una historia como PNG (`lib/contenido/placas.tsx`).
 *
 * Va por GET con la pantalla en la URL, no por id: así la vista previa del
 * editor muestra lo que se está escribiendo sin guardar, un `<img>` alcanza
 * para verla y la misma URL sirve para descargarla. No toca la base.
 *
 *   ?f=carrusel&t=problema&h=&i=0&n=7&p={"texto":…,"plantilla":…,"sticker":…}
 */

import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { leerPedido, respuestaPng } from '@/lib/contenido/render'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const error = (status: number, mensaje: string) =>
  NextResponse.json({ error: mensaje }, { status })

export async function GET(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'Se venció la sesión. Recargá la página.')

  const q = new URL(req.url).searchParams
  const pedido = leerPedido({
    f: q.get('f'),
    t: q.get('t'),
    h: q.get('h'),
    i: q.get('i'),
    n: q.get('n'),
    p: q.get('p'),
  })
  if (typeof pedido === 'string') return error(400, pedido)

  try {
    const png = respuestaPng(pedido, {
      // La URL lleva todo lo que cambia la imagen: si se repite, es la misma.
      'Cache-Control': 'private, max-age=86400, immutable',
    })
    return png ?? error(400, 'No hay nada para dibujar.')
  } catch (e) {
    console.error('[contenido/placa]', e)
    return error(500, 'No se pudo dibujar la placa.')
  }
}
