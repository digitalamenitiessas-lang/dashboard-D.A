/**
 * Dibuja una pantalla de una pieza como PNG o JPEG. Lo usan la vista previa
 * (`app/api/contenido/placa`) y la imagen que Instagram viene a buscar al
 * publicar (`app/api/instagram/imagen`).
 */

import 'server-only'

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { ImageResponse } from 'next/og'

import { dibujarPlaca, type Marca } from './placas'
import {
  FORMATOS,
  HERRAMIENTAS,
  TAMANO,
  TEMAS,
  aPantallas,
  type Formato,
  type MarcoPlaca,
  type Pantalla,
  type Tema,
} from './datos'

const TOPE_PANTALLA = 4000
const TOPE_PANTALLAS = 20

/**
 * Lo que llega en la URL (`urlPlaca`), validado. `p` es la pantalla en JSON:
 * se normaliza como cualquier pantalla que venga de la base.
 */
export function leerPedido(q: {
  f?: string | null
  t?: string | null
  h?: string | null
  i?: string | null
  n?: string | null
  p?: string | null
}): PedidoPlaca | string {
  const formato = q.f as Formato
  const tema = q.t as Tema
  const indice = Number(q.i)
  const total = Number(q.n)
  const crudo = q.p ?? ''
  if (!FORMATOS.some((x) => x.value === formato) || !TAMANO[formato]) {
    return 'Ese formato no lleva imágenes.'
  }
  if (!TEMAS.some((x) => x.value === tema)) return 'Falta el tema.'
  if (
    !Number.isInteger(indice) ||
    !Number.isInteger(total) ||
    total < 1 ||
    total > TOPE_PANTALLAS ||
    indice < 0 ||
    indice >= total
  ) {
    return 'Pantalla fuera de rango.'
  }
  if (crudo.length > TOPE_PANTALLA) return 'La pantalla es demasiado larga.'
  let pantalla: Pantalla | undefined
  try {
    pantalla = aPantallas([JSON.parse(crudo)])[0]
  } catch {
    pantalla = undefined
  }
  if (!pantalla) return 'No se entendió la pantalla.'
  const h = q.h ?? ''
  return {
    marco: { formato, tema, herramienta: HERRAMIENTAS.some((x) => x.slug === h) ? h : null },
    pantalla,
    indice,
    total,
  }
}

const MARCA_DIR = path.join(process.cwd(), 'lib', 'contenido', 'marca')

type Fuentes = NonNullable<ConstructorParameters<typeof ImageResponse>[1]>['fonts']
let recursos: { marca: Marca; fuentes: Fuentes } | null = null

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
    fuentes: [
      fuente('Karla-Light.ttf', 300),
      fuente('Karla-Regular.ttf', 400),
      fuente('Karla-Bold.ttf', 700),
      fuente('Karla-ExtraBold.ttf', 800),
    ],
  }
  return recursos
}

export interface PedidoPlaca {
  marco: MarcoPlaca
  pantalla: Pantalla
  indice: number
  total: number
}

/** La respuesta PNG de `next/og`, o null si esa pantalla no lleva imagen. */
export function respuestaPng(
  { marco, pantalla, indice, total }: PedidoPlaca,
  headers?: Record<string, string>,
): ImageResponse | null {
  // Para dibujar la pantalla i de n alcanza con que las otras existan.
  const pantallas: Pantalla[] = Array.from({ length: total }, (_, k) =>
    k === indice ? pantalla : { texto: '', sticker: null, detalle: '', plantilla: 'texto' },
  )
  const { marca, fuentes } = cargar()
  const placa = dibujarPlaca({ pieza: { ...marco, pantallas }, indice, marca })
  if (!placa) return null
  return new ImageResponse(placa.elemento, {
    width: placa.ancho,
    height: placa.alto,
    fonts: fuentes,
    headers,
  })
}

/** La misma placa en JPEG, que es lo único que acepta Instagram. */
export async function placaJpeg(pedido: PedidoPlaca): Promise<Buffer | null> {
  const png = respuestaPng(pedido)
  if (!png) return null
  const { default: sharp } = await import('sharp')
  return sharp(Buffer.from(await png.arrayBuffer()))
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4', progressive: false })
    .toBuffer()
}
