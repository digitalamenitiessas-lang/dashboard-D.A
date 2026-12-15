/**
 * Contenido para Instagram: tipos, listas fijas y cuentas de la semana.
 *
 * Sirve a las dos puntas: las pantallas (store, /contenido) y las rutas de
 * IA del servidor. Por eso no lleva 'use client' ni importa nada del
 * navegador.
 *
 * Las tablas salen de `supabase/42_contenido.sql`. Las listas de formatos,
 * temas, estados y motivos están repetidas en los `check` de la base: si se
 * suma uno, va en los dos lados.
 */

/* ------------------------------------------------------------------ */
/* Listas fijas                                                        */
/* ------------------------------------------------------------------ */

export const FORMATOS = [
  { value: 'historias', label: 'Historias', ayuda: 'La secuencia de un día, de 3 a 5 pantallas' },
  { value: 'carrusel', label: 'Carrusel', ayuda: 'Post de varias placas' },
  { value: 'reel', label: 'Reel', ayuda: 'Video corto' },
  { value: 'imagen', label: 'Imagen', ayuda: 'Post de una sola placa' },
] as const
export type Formato = (typeof FORMATOS)[number]['value']

export const TEMAS = [
  {
    value: 'problema',
    label: 'Problema que resolvemos',
    ayuda: 'Un dolor típico de un negocio (el WhatsApp que no para, los turnos, las planillas) y cómo se resuelve',
  },
  {
    value: 'amenities_gratis',
    label: 'Amenities gratis',
    ayuda: 'Una herramienta gratis de la web y para qué sirve',
  },
  {
    value: 'detras_de_escena',
    label: 'Detrás de escena',
    ayuda: 'Cómo trabajamos: una reunión, un boceto, una entrega',
  },
  { value: 'tip', label: 'Tip', ayuda: 'Un consejo corto y útil para un negocio' },
  {
    value: 'pregunta',
    label: 'Pregunta o encuesta',
    ayuda: 'Algo para que la gente responda (sobre todo en historias)',
  },
  {
    value: 'caso',
    label: 'Recordar un caso',
    ayuda: 'Volver a un caso ya publicado, desde otro ángulo',
  },
] as const
export type Tema = (typeof TEMAS)[number]['value']

export const ESTADOS = [
  { value: 'idea', label: 'Idea' },
  { value: 'en_produccion', label: 'En producción' },
  { value: 'lista', label: 'Lista' },
  { value: 'publicada', label: 'Publicada' },
  { value: 'descartada', label: 'Descartada' },
] as const
export type EstadoPieza = (typeof ESTADOS)[number]['value']

export const MOTIVOS_DESCARTE = [
  { value: 'tema', label: 'El tema' },
  { value: 'texto', label: 'Cómo está dicho' },
  { value: 'repetido', label: 'Ya lo hicimos' },
  { value: 'momento', label: 'No es el momento' },
  { value: 'otro', label: 'Otro' },
] as const
export type MotivoDescarte = (typeof MOTIVOS_DESCARTE)[number]['value']

export const STICKERS = [
  { value: 'encuesta', label: 'Encuesta' },
  { value: 'pregunta', label: 'Caja de preguntas' },
  { value: 'link', label: 'Link' },
  { value: 'cuenta_regresiva', label: 'Cuenta regresiva' },
] as const
export type Sticker = (typeof STICKERS)[number]['value']

export const etiqueta = <T extends string>(
  lista: readonly { value: T; label: string }[],
  valor: T | null | undefined,
): string => lista.find((x) => x.value === valor)?.label ?? valor ?? ''

/**
 * Las herramientas gratis de digitalamenities.com.ar/herramientas.
 *
 * Copia de `digital-amenities-landing/src/data/herramientas.ts`: cuando se
 * sume una herramienta a la web, hay que agregarla también acá.
 */
export const HERRAMIENTAS = [
  {
    slug: 'anotador-de-truco',
    nombre: 'Anotador de truco',
    bajada: 'A 15 o a 30, con los fósforos dibujados, deshacer y la pantalla siempre prendida.',
    para: 'Para la mesa',
  },
  {
    slug: 'dividir-gastos',
    nombre: 'Dividir gastos',
    bajada:
      'Cada uno carga lo que puso y te dice quién le transfiere a quién, con la menor cantidad de transferencias.',
    para: 'Para la juntada',
  },
  {
    slug: 'link-de-whatsapp',
    nombre: 'Link de WhatsApp y QR',
    bajada:
      'Escribís tu número y un mensaje, y te da el link para compartir y un QR listo para imprimir.',
    para: 'Para tu negocio',
  },
] as const

export const urlHerramienta = (slug: string) =>
  `https://digitalamenities.com.ar/herramientas/${slug}`

/**
 * Los casos que ya están publicados (en la web y en Instagram). Son lo
 * único de clientes que la IA puede nombrar: el resto de los proyectos no
 * se cuenta sin permiso.
 *
 * Sale de `caseStudies` en `digital-amenities-landing/src/data/site-content.ts`.
 */
export const CASOS_PUBLICADOS = [
  { nombre: 'Casa Fe', rubro: 'Pilates', resultado: 'Turnos, cupos, listas de espera y cobros funcionando desde el día de apertura; de 178 requerimientos a un sistema funcionando en 24 días.' },
  { nombre: 'Hotel Mediterráneo', rubro: 'Hotelería', resultado: 'Reservas, habitaciones, limpieza y cierres de caja conectados, con un asistente de IA.' },
  { nombre: 'Malala', rubro: 'Belleza', resultado: 'Turnos online, caja, stock y comisiones de dos sucursales en un solo sistema.' },
  { nombre: 'La Vieja Escuela', rubro: 'Bar café', resultado: 'Compras, stock y producción de dos sucursales, sincronizados con Fudo.' },
  { nombre: 'Bonivibe', rubro: 'Indumentaria', resultado: 'Tienda, stock, pedidos y promociones en un solo sistema.' },
  { nombre: 'Miska Muska', rubro: 'Pastelería', resultado: 'Un asistente de IA que atiende el WhatsApp con la personalidad de la marca: pedidos, fotos, cursos y pase a una persona cuando hace falta.' },
] as const

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

/**
 * Cómo se dibuja cada pantalla (`lib/contenido/placas.tsx`). Todo sale del
 * mismo `texto`: la primera línea es el título y las demás, el cuerpo, con
 * convenciones por plantilla que explica `ayuda`. Entre *asteriscos* va en
 * negrita.
 */
export const PLANTILLAS = [
  {
    value: 'portada',
    label: 'Portada',
    ayuda: 'Línea 1: el gancho (lo importante entre *asteriscos*). Línea 2, opcional: la bajada.',
  },
  {
    value: 'texto',
    label: 'Texto',
    ayuda: 'Línea 1: el título. Las demás: el cuerpo, corto.',
  },
  {
    value: 'lista',
    label: 'Lista',
    ayuda: 'Línea 1: el título. Después, un ítem por línea; «Título — detalle» si lleva explicación.',
  },
  {
    value: 'chat',
    label: 'Chat de WhatsApp',
    ayuda: 'Línea 1: el título. Después, un mensaje por línea: «C: …» lo escribe el cliente y «N: …», el negocio.',
  },
  {
    value: 'dato',
    label: 'Dato grande',
    ayuda: 'Línea 1: el número o la palabra grande (ej. «24 días»). Línea 2: qué es. Línea 3, opcional: la explicación.',
  },
  {
    value: 'antes_despues',
    label: 'Antes y después',
    ayuda: 'Línea 1: el título. Después, líneas «Antes: …» y «Después: …».',
  },
  {
    value: 'cierre',
    label: 'Cierre',
    ayuda: 'Línea 1: la invitación (ej. «¿Te pasa?»). Línea 2, opcional: una frase más. Abajo va el contacto.',
  },
] as const
export type Plantilla = (typeof PLANTILLAS)[number]['value']

export interface Pantalla {
  texto: string
  sticker: Sticker | null
  /** Opciones de la encuesta, la pregunta de la caja, adónde va el link. */
  detalle: string
  /** null = la que corresponde por su lugar (`plantillaDe`). */
  plantilla: Plantilla | null
}

/** La plantilla de una pantalla: la elegida, o portada la primera, cierre la última y texto el resto. */
export function plantillaDe(p: Pantalla, i: number, total: number): Plantilla {
  if (p.plantilla) return p.plantilla
  if (i === 0) return 'portada'
  if (i === total - 1 && total > 2) return 'cierre'
  return 'texto'
}

/** Lo de la pieza que cambia cómo se dibujan sus pantallas. */
export interface MarcoPlaca {
  formato: Formato
  tema: Tema
  herramienta: string | null
}

/** La URL que dibuja la pantalla `i` de `total` (`app/api/contenido/placa`). */
export function urlPlaca(marco: MarcoPlaca, pantalla: Pantalla, i: number, total: number): string {
  const q = new URLSearchParams({
    f: marco.formato,
    t: marco.tema,
    h: marco.herramienta ?? '',
    i: String(i),
    n: String(total),
    p: JSON.stringify({
      texto: pantalla.texto,
      plantilla: pantalla.plantilla,
      sticker: pantalla.sticker,
    }),
  })
  return `/api/contenido/placa?${q}`
}

/** Zonas que tapa Instagram en las historias (arriba la barra, abajo la caja de respuesta). */
export const SEGURO_HISTORIA = { arriba: 230, abajo: 330 }
/** Lo que la historia deja libre para el sticker, justo arriba de la zona de abajo. */
export const ESPACIO_STICKER = 360

/** Tamaño de las imágenes que salen de cada formato. El reel no tiene. */
export const TAMANO: Record<Formato, { ancho: number; alto: number } | null> = {
  historias: { ancho: 1080, alto: 1920 },
  carrusel: { ancho: 1080, alto: 1350 },
  imagen: { ancho: 1080, alto: 1350 },
  reel: null,
}

export interface Metricas {
  alcance: number | null
  meGusta: number | null
  comentarios: number | null
  guardados: number | null
  compartidos: number | null
  visitasPerfil: number | null
  respuestas: number | null
  toquesLink: number | null
  votos: number | null
  consultas: number | null
}

export interface Pieza extends Metricas {
  id: string
  titulo: string
  formato: Formato
  tema: Tema
  estado: EstadoPieza
  fecha: string | null
  responsableId: string | null
  herramienta: string | null
  texto: string
  pantallas: Pantalla[]
  guion: string
  porQue: string
  origen: 'manual' | 'ia'
  motivoDescarte: MotivoDescarte | null
  url: string | null
  publicadaAt: string | null
  /** El id del post en Instagram, si se publicó desde el dashboard. */
  igMediaId: string | null
  metricasAt: string | null
  createdAt: string
  updatedAt: string
}

export type PiezaInput = Partial<
  Omit<Pieza, 'id' | 'publicadaAt' | 'igMediaId' | 'metricasAt' | 'createdAt' | 'updatedAt'>
>

export interface SemanaInstagram {
  /** El lunes, yyyy-mm-dd. */
  semana: string
  seguidores: number | null
  consultasTotales: number | null
  nota: string
}

/** Qué números se le piden a cada formato. */
export const METRICAS_POST = [
  { key: 'alcance', label: 'Alcance' },
  { key: 'meGusta', label: 'Me gusta' },
  { key: 'comentarios', label: 'Comentarios' },
  { key: 'guardados', label: 'Guardados' },
  { key: 'compartidos', label: 'Compartidos' },
  { key: 'visitasPerfil', label: 'Visitas al perfil' },
  { key: 'consultas', label: 'Consultas' },
] as const satisfies readonly { key: keyof Metricas; label: string }[]

export const METRICAS_HISTORIAS = [
  { key: 'alcance', label: 'Alcance' },
  { key: 'respuestas', label: 'Respuestas' },
  { key: 'toquesLink', label: 'Toques en el link' },
  { key: 'votos', label: 'Votos de la encuesta' },
  { key: 'consultas', label: 'Consultas' },
] as const satisfies readonly { key: keyof Metricas; label: string }[]

export const metricasDe = (formato: Formato) =>
  formato === 'historias' ? METRICAS_HISTORIAS : METRICAS_POST

/* ------------------------------------------------------------------ */
/* De y hacia la base                                                  */
/* ------------------------------------------------------------------ */

const num = (v: unknown): number | null =>
  v === null || v === undefined || v === '' ? null : Number(v)

export function aPantallas(v: unknown): Pantalla[] {
  if (!Array.isArray(v)) return []
  return v.map((p) => {
    const o = (p ?? {}) as Record<string, unknown>
    const sticker = STICKERS.some((s) => s.value === o.sticker) ? (o.sticker as Sticker) : null
    const plantilla = PLANTILLAS.some((x) => x.value === o.plantilla)
      ? (o.plantilla as Plantilla)
      : null
    return {
      texto: typeof o.texto === 'string' ? o.texto : '',
      sticker,
      detalle: typeof o.detalle === 'string' ? o.detalle : '',
      plantilla,
    }
  })
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const aPieza = (r: any): Pieza => ({
  id: r.id,
  titulo: r.titulo,
  formato: r.formato,
  tema: r.tema,
  estado: r.estado,
  fecha: r.fecha,
  responsableId: r.responsable_id,
  herramienta: r.herramienta,
  texto: r.texto ?? '',
  pantallas: aPantallas(r.pantallas),
  guion: r.guion ?? '',
  porQue: r.por_que ?? '',
  origen: r.origen,
  motivoDescarte: r.motivo_descarte,
  url: r.url,
  publicadaAt: r.publicada_at,
  igMediaId: r.ig_media_id ?? null,
  alcance: num(r.alcance),
  meGusta: num(r.me_gusta),
  comentarios: num(r.comentarios),
  guardados: num(r.guardados),
  compartidos: num(r.compartidos),
  visitasPerfil: num(r.visitas_perfil),
  respuestas: num(r.respuestas),
  toquesLink: num(r.toques_link),
  votos: num(r.votos),
  consultas: num(r.consultas),
  metricasAt: r.metricas_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

export const aSemana = (r: any): SemanaInstagram => ({
  semana: r.semana,
  seguidores: num(r.seguidores),
  consultasTotales: num(r.consultas_totales),
  nota: r.nota ?? '',
})
/* eslint-enable @typescript-eslint/no-explicit-any */

const COLUMNAS: Record<keyof PiezaInput, string> = {
  titulo: 'titulo',
  formato: 'formato',
  tema: 'tema',
  estado: 'estado',
  fecha: 'fecha',
  responsableId: 'responsable_id',
  herramienta: 'herramienta',
  texto: 'texto',
  pantallas: 'pantallas',
  guion: 'guion',
  porQue: 'por_que',
  origen: 'origen',
  motivoDescarte: 'motivo_descarte',
  url: 'url',
  alcance: 'alcance',
  meGusta: 'me_gusta',
  comentarios: 'comentarios',
  guardados: 'guardados',
  compartidos: 'compartidos',
  visitasPerfil: 'visitas_perfil',
  respuestas: 'respuestas',
  toquesLink: 'toques_link',
  votos: 'votos',
  consultas: 'consultas',
}

/** Sólo las columnas que vienen en el input: sirve para crear y para cambiar una parte. */
export function filaPieza(input: PiezaInput): Record<string, unknown> {
  const fila: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(input) as [keyof PiezaInput, unknown][]) {
    if (v === undefined) continue
    const col = COLUMNAS[k]
    if (!col) continue
    fila[col] = typeof v === 'string' && k === 'titulo' ? v.trim() : v
  }
  return fila
}

/* ------------------------------------------------------------------ */
/* La semana                                                           */
/* ------------------------------------------------------------------ */

/**
 * El ritmo: historias martes y jueves, el post los miércoles. `dia` es el
 * día ISO (1 = lunes). Cambiar el ritmo es cambiar esta lista.
 */
export const RITMO = [
  { dia: 2, tipo: 'historias', label: 'Martes', que: 'Historias' },
  { dia: 3, tipo: 'post', label: 'Miércoles', que: 'Post' },
  { dia: 4, tipo: 'historias', label: 'Jueves', que: 'Historias' },
] as const
export type TipoLugar = (typeof RITMO)[number]['tipo']

export const tipoDe = (formato: Formato): TipoLugar =>
  formato === 'historias' ? 'historias' : 'post'

/** yyyy-mm-dd → Date local al mediodía (sin saltos por horario de verano). */
const aFecha = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`)
const aIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function sumarDias(iso: string, dias: number): string {
  const d = aFecha(iso)
  d.setDate(d.getDate() + dias)
  return aIso(d)
}

/** 1 = lunes … 7 = domingo. */
export function diaIso(iso: string): number {
  const d = aFecha(iso).getDay()
  return d === 0 ? 7 : d
}

export const lunesDe = (iso: string) => sumarDias(iso, 1 - diaIso(iso))

export interface Lugar {
  fecha: string
  tipo: TipoLugar
  label: string
  que: string
  /** La pieza que ocupa el lugar, o null si está vacío. */
  pieza: Pieza | null
  /** Ideas con esa fecha que esperan que alguien las apruebe o las descarte. */
  propuestas: Pieza[]
}

const AVANCE: Record<EstadoPieza, number> = {
  publicada: 4,
  lista: 3,
  en_produccion: 2,
  idea: 1,
  descartada: 0,
}

/** Las piezas que cuentan para el ritmo: con fecha y no descartadas ni en idea. */
export const ocupaLugar = (p: Pieza) =>
  !!p.fecha && p.estado !== 'descartada' && p.estado !== 'idea'

/** Los tres lugares de la semana del `lunes`, cada uno con su pieza si la hay. */
export function lugaresDeSemana(lunes: string, piezas: Pieza[]): Lugar[] {
  return RITMO.map((r) => {
    const fecha = sumarDias(lunes, r.dia - 1)
    const candidatas = piezas
      .filter((p) => ocupaLugar(p) && p.fecha === fecha && tipoDe(p.formato) === r.tipo)
      .sort((a, b) => AVANCE[b.estado] - AVANCE[a.estado])
    const propuestas = piezas.filter(
      (p) => p.estado === 'idea' && p.fecha === fecha && tipoDe(p.formato) === r.tipo,
    )
    return {
      fecha,
      tipo: r.tipo,
      label: r.label,
      que: r.que,
      pieza: candidatas[0] ?? null,
      propuestas,
    }
  })
}

/** Piezas con fecha en la semana que no caen en un lugar del ritmo (otro día, o un segundo post). */
export function extrasDeSemana(lunes: string, piezas: Pieza[]): Pieza[] {
  const domingo = sumarDias(lunes, 6)
  const enLugar = new Set(
    lugaresDeSemana(lunes, piezas).flatMap((l) => (l.pieza ? [l.pieza.id] : [])),
  )
  return piezas
    .filter((p) => ocupaLugar(p) && p.fecha! >= lunes && p.fecha! <= domingo && !enLugar.has(p.id))
    .sort((a, b) => a.fecha!.localeCompare(b.fecha!))
}

/** El primer lugar vacío de la semana para ese tipo, si hay. */
export function lugarLibre(lunes: string, piezas: Pieza[], tipo: TipoLugar): string | null {
  return lugaresDeSemana(lunes, piezas).find((l) => l.tipo === tipo && !l.pieza)?.fecha ?? null
}

/**
 * Cuántos días después de publicada se piden los números. Las historias
 * duran 24 horas y sus números quedan fijos al día siguiente; el post
 * sigue sumando unos días.
 */
export const DIAS_PARA_NUMEROS: Record<TipoLugar, number> = { historias: 1, post: 3 }

/** Días desde que se publicó (o desde su fecha, si no se sabe cuándo). */
export function diasPublicada(p: Pieza, hoy: string): number | null {
  const desde = p.publicadaAt?.slice(0, 10) ?? p.fecha
  if (!desde) return null
  return Math.round((aFecha(hoy).getTime() - aFecha(desde).getTime()) / 86400000)
}

export function faltanNumeros(p: Pieza, hoy: string): boolean {
  if (p.estado !== 'publicada' || p.metricasAt) return false
  const d = diasPublicada(p, hoy)
  return d !== null && d >= DIAS_PARA_NUMEROS[tipoDe(p.formato)]
}

/** Lo que mide cada pieza en una línea, para las listas. */
export function resumenNumeros(p: Pieza): string {
  if (!p.metricasAt) return ''
  const partes: string[] = []
  if (p.alcance !== null) partes.push(`${p.alcance.toLocaleString('es-AR')} de alcance`)
  if (p.formato === 'historias') {
    if (p.respuestas) partes.push(`${p.respuestas} respuestas`)
    if (p.votos) partes.push(`${p.votos} votos`)
    if (p.toquesLink) partes.push(`${p.toquesLink} toques`)
  } else {
    if (p.meGusta !== null) partes.push(`${p.meGusta} me gusta`)
    if (p.guardados) partes.push(`${p.guardados} guardados`)
    if (p.compartidos) partes.push(`${p.compartidos} compartidos`)
  }
  if (p.consultas !== null) partes.push(`${p.consultas} consulta${p.consultas === 1 ? '' : 's'}`)
  return partes.join(' · ')
}

export const pantallaVacia = (): Pantalla => ({
  texto: '',
  sticker: null,
  detalle: '',
  plantilla: null,
})

/** Las pantallas con las que arranca una pieza nueva según su formato. */
export const pantallasIniciales = (formato: Formato): Pantalla[] =>
  formato === 'historias' || formato === 'carrusel'
    ? [pantallaVacia()]
    : []
