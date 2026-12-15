/**
 * Dibuja una placa o una historia como PNG (`lib/contenido/placas.tsx`).
 *
 * Va por GET con la pantalla en la URL, no por id: así la vista previa del
 * editor muestra lo que se está escribiendo sin guardar, un `<img>` alcanza
 * para verla y la misma URL sirve para descargarla. No toca la base.
 *
 *   ?f=carrusel&t=problema&h=&i=0&n=7&p={"texto":…,"plantilla":…,"sticker":…}
 */

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { ImageResponse } from 'next/og'
import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import {
  FORMATOS,
  HERRAMIENTAS,
  TAMANO,
  TEMAS,
  aPantallas,
  type Formato,
  type Pantalla,
  type Tema,
} from '@/lib/contenido/datos'
import { dibujarPlaca, type Marca } from '@/lib/contenido/placas'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TOPE_PANTALLA = 4000
const TOPE_PANTALLAS = 20

const MARCA_DIR = path.join(process.cwd(), 'lib', 'contenido', 'marca')

let recursos: { marca: Marca; fuentes: ConstructorParameters<typeof ImageResponse>[1] } | null =
  null

/** Fuentes y logos se leen una vez por proceso. */
function cargar() {
  if (recursos) return recursos
  const leer = (f: string) => readFileSync(path.join(MARCA_DIR, f))
  const svg = (f: string) => `data:image/svg+xml;base64,${leer(f).toString('base64')}`
  const fuente = (f: string, weight: 300 | 400 | 700 | 800) => ({
    name: 'Karla',
    data: leer(f),
    weight,
    style: 'normal' as const,
  })
  recursos = {
    marca: {
      logoNegro: svg('da-negro.svg'),
      logoBlanco: svg('da-blanco.svg'),
      isoNegro: svg('iso-da-dark.svg'),
      isoBlanco: svg('iso-da-light.svg'),
    },
    fuentes: {
      fonts: [
        fuente('Karla-Light.ttf', 300),
        fuente('Karla-Regular.ttf', 400),
        fuente('Karla-Bold.ttf', 700),
        fuente('Karla-ExtraBold.ttf', 800),
      ],
    },
  }
  return recursos
}

const error = (status: number, mensaje: string) =>
  NextResponse.json({ error: mensaje }, { status })

export async function GET(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'Se venció la sesión. Recargá la página.')

  const q = new URL(req.url).searchParams
  const formato = q.get('f') as Formato
  const tema = q.get('t') as Tema
  const herramienta = q.get('h') ?? ''
  const indice = Number(q.get('i'))
  const total = Number(q.get('n'))
  const crudo = q.get('p') ?? ''

  if (!FORMATOS.some((x) => x.value === formato) || !TAMANO[formato]) {
    return error(400, 'Ese formato no lleva imágenes.')
  }
  if (!TEMAS.some((x) => x.value === tema)) return error(400, 'Falta el tema.')
  if (
    !Number.isInteger(indice) ||
    !Number.isInteger(total) ||
    total < 1 ||
    total > TOPE_PANTALLAS ||
    indice < 0 ||
    indice >= total
  ) {
    return error(400, 'Pantalla fuera de rango.')
  }
  if (crudo.length > TOPE_PANTALLA) return error(400, 'La pantalla es demasiado larga.')

  let pantalla: Pantalla
  try {
    // Se normaliza como cualquier pantalla que venga de la base.
    pantalla = aPantallas([JSON.parse(crudo)])[0]
  } catch {
    return error(400, 'No se entendió la pantalla.')
  }
  if (!pantalla) return error(400, 'No se entendió la pantalla.')

  // Para dibujar la pantalla i de n alcanza con que las otras existan.
  const pantallas: Pantalla[] = Array.from({ length: total }, (_, k) =>
    k === indice ? pantalla : { texto: '', sticker: null, detalle: '', plantilla: 'texto' },
  )

  const { marca, fuentes } = cargar()
  const placa = dibujarPlaca({
    pieza: {
      formato,
      tema,
      herramienta: HERRAMIENTAS.some((x) => x.slug === herramienta) ? herramienta : null,
      pantallas,
    },
    indice,
    marca,
  })
  if (!placa) return error(400, 'No hay nada para dibujar.')

  try {
    return new ImageResponse(placa.elemento, {
      width: placa.ancho,
      height: placa.alto,
      ...fuentes,
      headers: {
        // La URL lleva todo lo que cambia la imagen: si se repite, es la misma.
        'Cache-Control': 'private, max-age=86400, immutable',
      },
    })
  } catch (e) {
    console.error('[contenido/placa]', e)
    return error(500, 'No se pudo dibujar la placa.')
  }
}
