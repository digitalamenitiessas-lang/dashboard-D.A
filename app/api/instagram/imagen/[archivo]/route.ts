/**
 * La imagen que Meta viene a buscar al publicar: Instagram no recibe
 * archivos, pide una URL pública en JPEG.
 *
 * Es la única ruta de la API que no pide sesión. Termina en .jpg, así que
 * el proxy no la toca (ver el matcher de `proxy.ts`), y a cambio cada URL
 * va firmada con una clave que sale de META_APP_SECRET y vence en una hora:
 * nadie de afuera puede pedir una imagen que el dashboard no haya armado.
 *
 *   /api/instagram/imagen/<datos>.<firma>.jpg
 */

import { NextResponse } from 'next/server'

import { leerPedido, placaJpeg } from '@/lib/contenido/render'
import { verificar } from '@/lib/instagram/meta'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface DatosImagen {
  f: string
  t: string
  h: string
  i: string
  n: string
  p: string
  exp: number
}

const no = () => new NextResponse('No encontrada', { status: 404 })

export async function GET(_req: Request, ctx: { params: Promise<{ archivo: string }> }) {
  const { archivo } = await ctx.params
  if (!archivo.endsWith('.jpg')) return no()
  let datos: DatosImagen | null = null
  try {
    datos = verificar<DatosImagen>(archivo.slice(0, -4))
  } catch {
    datos = null
  }
  if (!datos) return no()

  const pedido = leerPedido(datos)
  if (typeof pedido === 'string') return no()
  try {
    const jpeg = await placaJpeg(pedido)
    if (!jpeg) return no()
    return new NextResponse(new Uint8Array(jpeg), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Content-Length': String(jpeg.length),
        'Cache-Control': 'public, max-age=3600',
      },
    })
  } catch (e) {
    console.error('[instagram/imagen]', e)
    return new NextResponse('No se pudo dibujar', { status: 500 })
  }
}
