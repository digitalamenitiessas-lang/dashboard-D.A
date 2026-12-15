/**
 * «Publicar ahora en Instagram»: sube las placas de la pieza (carrusel o
 * imagen) con el texto del post y la deja publicada con su link.
 *
 * Lee la pieza de la base, así que la pantalla guarda antes de pedir. Las
 * historias no pasan por acá: sus stickers solo se ponen desde la app.
 */

import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { aPieza, urlPlaca } from '@/lib/contenido/datos'
import { ErrorMeta, configMeta, descifrar, firmar, publicar } from '@/lib/instagram/meta'
import type { DatosImagen } from '@/app/api/instagram/imagen/[archivo]/route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 180

const error = (status: number, mensaje: string) =>
  NextResponse.json({ error: mensaje }, { status })

/** Marca de «publicando» en ig_media_id: frena el doble toque y dos personas a la vez. */
const PUBLICANDO = 'publicando:'
const TRABA_VIEJA_MS = 10 * 60 * 1000

/** Hoy en Tucumán: el servidor corre en UTC. */
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Tucuman' })

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'Se venció la sesión. Recargá la página.')
  if (!configMeta().lista) return error(503, 'Falta META_APP_SECRET en el servidor.')

  let id = ''
  try {
    const cuerpo = (await req.json()) as { id?: unknown }
    id = typeof cuerpo.id === 'string' ? cuerpo.id : ''
  } catch {
    // queda vacío
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return error(400, 'Falta la pieza.')

  const [pz, cx] = await Promise.all([
    supabase.from('contenido_piezas').select('*').eq('id', id).maybeSingle(),
    supabase.from('instagram_conexion').select('*').eq('id', 1).maybeSingle(),
  ])
  if (cx.error?.code === '42P01') return error(409, 'Falta correr 43_instagram_conexion.sql.')
  if (pz.error || cx.error) {
    console.error('[contenido/publicar] base:', pz.error ?? cx.error)
    return error(500, 'No se pudo leer la pieza.')
  }
  if (!pz.data) return error(404, 'La pieza ya no existe.')
  if (!cx.data) return error(409, 'Instagram no está conectado. Conectalo desde Contenido.')

  const pieza = aPieza(pz.data)
  if (pieza.formato !== 'carrusel' && pieza.formato !== 'imagen') {
    return error(400, 'Desde acá se publican carruseles e imágenes. Las historias, desde el celu.')
  }
  if (pieza.estado === 'publicada' || (pieza.igMediaId && !pieza.igMediaId.startsWith(PUBLICANDO))) {
    return error(409, 'Esta pieza ya está publicada.')
  }
  const pantallas = pieza.pantallas.filter((p) => p.texto.trim())
  if (pantallas.length === 0) return error(400, 'La pieza no tiene placas con texto.')
  if (pantallas.length > 10) return error(400, 'Instagram acepta hasta 10 placas por carrusel.')
  if (pieza.formato === 'carrusel' && pantallas.length < 2) {
    return error(400, 'Un carrusel necesita al menos 2 placas.')
  }
  const texto = pieza.texto.trim()
  if (texto.length > 2200) return error(400, 'El texto del post pasa los 2200 caracteres.')
  if ((texto.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 30) {
    return error(400, 'Instagram acepta hasta 30 hashtags.')
  }

  // La traba: solo uno publica esta pieza. Si quedó una vieja (se cortó
  // a mitad de camino), se pisa.
  const traba = `${PUBLICANDO}${Date.now()}`
  const vieja = pieza.igMediaId?.startsWith(PUBLICANDO)
    ? Date.now() - Number(pieza.igMediaId.slice(PUBLICANDO.length)) > TRABA_VIEJA_MS
    : false
  const tomar = supabase.from('contenido_piezas').update({ ig_media_id: traba }).eq('id', id)
  const { data: tomada, error: errTraba } = await (pieza.igMediaId
    ? vieja
      ? tomar.eq('ig_media_id', pieza.igMediaId)
      : tomar.eq('id', '00000000-0000-0000-0000-000000000000')
    : tomar.is('ig_media_id', null)
  ).select('id')
  if (errTraba) {
    console.error('[contenido/publicar] traba:', errTraba)
    return error(500, 'No se pudo preparar la publicación.')
  }
  if (!tomada?.length) return error(409, 'Esta pieza ya se está publicando.')
  const soltar = () =>
    supabase.from('contenido_piezas').update({ ig_media_id: null }).eq('id', id).eq('ig_media_id', traba)

  try {
    const { base } = configMeta()
    const exp = Math.floor(Date.now() / 1000) + 3600
    const imagenes = pantallas.map((p, i) => {
      const q = new URL(urlPlaca(pieza, p, i, pantallas.length), base).searchParams
      const datos: DatosImagen = {
        f: q.get('f')!,
        t: q.get('t')!,
        h: q.get('h') ?? '',
        i: q.get('i')!,
        n: q.get('n')!,
        p: q.get('p')!,
        exp,
      }
      return `${base}/api/instagram/imagen/${firmar(datos)}.jpg`
    })

    const { mediaId, permalink } = await publicar({
      igUserId: cx.data.ig_user_id,
      token: descifrar(cx.data.token_cifrado),
      imagenes,
      texto,
    })
    console.info(`[contenido/publicar] ${id} → ${mediaId} (${imagenes.length} imágenes)`)

    const { error: errFin } = await supabase
      .from('contenido_piezas')
      .update({ estado: 'publicada', url: permalink, fecha: hoy(), ig_media_id: mediaId })
      .eq('id', id)
    if (errFin) {
      // Ya está en Instagram: que no se vuelva a publicar aunque falle esto.
      console.error('[contenido/publicar] guardar:', errFin)
      return NextResponse.json({
        permalink,
        aviso: 'Se publicó, pero no se pudo marcar en el dashboard. Marcala a mano.',
      })
    }
    return NextResponse.json({ permalink })
  } catch (e) {
    await soltar()
    console.error('[contenido/publicar]', e)
    return error(502, e instanceof ErrorMeta ? e.message : 'No se pudo publicar en Instagram.')
  }
}
