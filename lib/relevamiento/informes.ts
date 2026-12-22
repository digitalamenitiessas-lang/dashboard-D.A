import type { z } from 'zod'

import { renglones, type Datos, type Items } from './datos'
import { SECCIONES, estaCerrada, type Estado } from './guia'
import { VALORES, type Fila, type TipoBloque, type esquemaBloque } from './informes-ia'
import { esquemaPlan } from './plan'

/**
 * Los informes que se muestran al cliente, armados con bloques editables.
 *
 * Viven en `relevamiento_items`, como todo lo demás, así heredan la copia
 * local, el trabajo sin conexión y la sincronización:
 *
 *   i:<informe>            nombre y fecha
 *   i:<informe>:<bloque>   un bloque
 *
 * Una fila por bloque y no el informe entero: dos personas pueden editar
 * bloques distintos a la vez sin pisarse. `armarInforme` no mira las claves
 * `i:`, así que un informe nunca se usa como material para la IA.
 */

export * from './informes-ia'

export type Contenido = Omit<z.infer<typeof esquemaBloque>, 'filas'> & { filas: Fila[] }
export type Bloque = Contenido & { clave: string; orden: number }

export const FILA_VACIA: Fila = { titulo: '', detalle: '', extra: '', nivel: 'ninguno' }

export const claveInforme = (id: string) => `i:${id}`
export const claveBloqueNuevo = (idInforme: string) => `i:${idInforme}:${crypto.randomUUID()}`

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** Los informes vivos, del más nuevo al más viejo. */
export function informes(items: Items) {
  return Object.entries(items)
    .filter(([clave, d]) => /^i:[^:]+$/.test(clave) && !d.borrado)
    .map(([clave, d]) => ({ id: clave.slice(2), nombre: str(d.nombre) || 'Informe', creado: str(d.creado) }))
    .sort((a, b) => b.creado.localeCompare(a.creado))
}

/** Lo guardado puede venir de otra versión de la pantalla: se completa lo que falte. */
function leerBloque(clave: string, d: Datos): Bloque {
  const filas = Array.isArray(d.filas) ? (d.filas as Partial<Fila>[]) : []
  return {
    clave,
    orden: typeof d.orden === 'number' ? d.orden : 0,
    tipo: VALORES.includes(d.tipo as TipoBloque) ? (d.tipo as TipoBloque) : 'texto',
    titulo: typeof d.titulo === 'string' ? d.titulo : '',
    texto: typeof d.texto === 'string' ? d.texto : '',
    interno: d.interno === true,
    filas: filas.map((f) => ({ ...FILA_VACIA, ...f })),
  }
}

export function bloquesDe(items: Items, idInforme: string): Bloque[] {
  const prefijo = `i:${idInforme}:`
  return Object.entries(items)
    .filter(([clave, d]) => clave.startsWith(prefijo) && !d.borrado)
    .map(([clave, d]) => leerBloque(clave, d))
    .sort((a, b) => a.orden - b.orden || a.clave.localeCompare(b.clave))
}

/** «16.799», «$ 12.514,5 M» o «80 %» como número, para dibujar la barra. */
export function numero(texto: string): number {
  const limpio = texto.replace(/[^\d.,-]/g, '')
  const n = Number(
    limpio.includes(',')
      ? limpio.replace(/\./g, '').replace(',', '.')
      : /^-?\d{1,3}(\.\d{3})+$/.test(limpio)
        ? limpio.replace(/\./g, '')
        : limpio,
  )
  return Number.isFinite(n) ? Math.max(0, n) : 0
}

const fila = (f: Partial<Fila>): Fila => ({ ...FILA_VACIA, ...f })

/** Un informe armado con lo ya cargado, sin IA: sale al instante y no inventa nada. */
export function desdeLoRelevado(items: Items, titulo: string): Contenido[] {
  const hallazgos = renglones(items, 'hallazgos').map(({ datos }) => {
    const nivel = str(datos.severidad).toLowerCase()
    return fila({
      titulo: str(datos.titulo),
      detalle: str(datos.detalle),
      extra: str(datos.idea),
      nivel: nivel === 'alta' || nivel === 'media' || nivel === 'baja' ? nivel : 'ninguno',
    })
  })
  const peso = { alta: 0, media: 1, baja: 2, ninguno: 3 }
  hallazgos.sort((a, b) => peso[a.nivel] - peso[b.nivel])
  const pasos = renglones(items, 'pasos')
    .sort((a, b) => numero(str(a.datos.orden)) - numero(str(b.datos.orden)))
    .map(({ datos }) =>
      fila({
        titulo: str(datos.paso),
        detalle: [str(datos.quien), str(datos.herramienta)].filter(Boolean).join(' · '),
        extra: str(datos.riesgo),
      }),
    )
  const pendientes = renglones(items, 'pendientes')
    .filter(({ datos }) => str(datos.estado) !== 'Hecho')
    .map(({ datos }) =>
      fila({
        titulo: str(datos.que),
        detalle: [str(datos.quien), str(datos.cuando)].filter(Boolean).join(' · '),
      }),
    )
  const abiertas = SECCIONES.flatMap((s) => s.preguntas)
    .filter((p) => !estaCerrada((items[`p:${p.id}`]?.estado as Estado) ?? 'pendiente'))
    .map((p) => fila({ titulo: p.texto }))
  const plan = esquemaPlan.safeParse(items.plan?.plan)

  const bloques: Contenido[] = [
    { tipo: 'texto', titulo, texto: plan.success ? plan.data.resumen : '', filas: [], interno: false },
    {
      tipo: 'cifras',
      titulo: '',
      texto: '',
      interno: false,
      filas: [
        fila({ titulo: String(pasos.length), detalle: 'pasos del proceso relevados' }),
        fila({ titulo: String(hallazgos.length), detalle: 'hallazgos' }),
        fila({
          titulo: String(hallazgos.filter((h) => h.nivel === 'alta').length),
          detalle: 'de severidad alta',
        }),
      ],
    },
    { tipo: 'circuito', titulo: 'Cómo funciona hoy', texto: '', filas: pasos, interno: false },
    // Los registros nombran personas y citan reuniones: se muestran al cliente solo si alguien los revisa.
    { tipo: 'tarjetas', titulo: 'Qué encontramos', texto: '', filas: hallazgos, interno: true },
  ]
  if (plan.success) {
    bloques.push(
      {
        tipo: 'tabla',
        titulo: 'Qué se puede hacer',
        texto: '',
        interno: false,
        filas: plan.data.modulos.map((m) =>
          fila({ titulo: m.nombre, detalle: m.que_hace, extra: m.datos }),
        ),
      },
      {
        tipo: 'etapas',
        titulo: 'Plan de trabajo',
        texto: '',
        interno: false,
        filas: plan.data.etapas.map((e) =>
          fila({ titulo: e.nombre, extra: e.duracion, detalle: e.entregables.join('\n') }),
        ),
      },
    )
  }
  bloques.push(
    { tipo: 'lista', titulo: 'Qué hace falta para avanzar', texto: '', filas: pendientes, interno: true },
    { tipo: 'lista', titulo: 'Preguntas sin cerrar', texto: '', filas: abiertas, interno: true },
  )
  return bloques.filter((b, i) => i === 0 || b.filas.length > 0)
}
