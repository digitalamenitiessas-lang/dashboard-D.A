/**
 * La IA de Contenido: proponer la semana y redactar una pieza.
 *
 * Nada de esto publica ni guarda: devuelve texto que una persona revisa.
 * Las rutas (`app/api/contenido/*`) arman el contexto con lo que hay en la
 * base y la pantalla guarda lo que se acepte.
 */

import 'server-only'
import { z } from 'zod'

import { pedirJson } from '../ia/openrouter'
import {
  CASOS_PUBLICADOS,
  FORMATOS,
  HERRAMIENTAS,
  MOTIVOS_DESCARTE,
  PLANTILLAS,
  STICKERS,
  TEMAS,
  etiqueta,
  resumenNumeros,
  urlHerramienta,
  type Pieza,
  type TipoLugar,
} from './datos'

const MODELO = process.env.OPENROUTER_MODEL_CONTENIDO || undefined

/* ------------------------------------------------------------------ */
/* La voz                                                              */
/* ------------------------------------------------------------------ */

const EJEMPLO_POST = `¿Cuántos mensajes de WhatsApp recibe una pastelería por día? 📲

Así empezamos a trabajar con @miska.muska 🧁

Desarrollamos un asistente con inteligencia artificial que atiende su WhatsApp con la personalidad de la marca:

→ Responde qué hay hoy y cuánto sale, siempre desde el catálogo del día
→ Arma el pedido, manda fotos y pasa el alias
→ Inscribe a los cursos, con cupos por turno
→ Pasa la charla a una persona cuando hay que decidir

Y un panel donde el equipo ve cada conversación en vivo, la toma cuando hace falta y la cocina recibe la comanda.

El resultado: nadie queda sin respuesta, los pedidos quedan en orden y el asistente habla como Miska Muska, no como un robot.

¿Tu WhatsApp no para de sonar? Escribinos 👉 @digital.amenities

#CasosReales #DigitalAmenities #InteligenciaArtificial #WhatsApp #Pastelería #Tucumán #Automatización #SistemasAMedida`

const SISTEMA = `Llevás el Instagram de Digital Amenities (@digital.amenities), un estudio chico de Tucumán que hace software a medida para negocios: turnos, pedidos, stock, caja, cobros, portales para clientes, asistentes de IA que atienden el WhatsApp y webs. A cada sistema le dicen «amenity».

# Para qué es la cuenta

Mantenerla activa y que la encuentren dueños de negocios chicos y medianos que tienen un problema que un sistema resuelve. La regla es «vender sin vender»: contar un problema real y cómo se resuelve, mostrar cómo trabajamos, dar algo útil. Nunca precios, promociones, descuentos ni «contratanos». El cierre es una invitación suave: una pregunta, «escribinos», el link de WhatsApp.

# La voz

- Español rioplatense con voseo, cercano y claro. Frases cortas. Con tildes y signos de apertura (¿ ¡).
- Sin jerga técnica: nada de «API», «backend», «base de datos», «deploy». Se habla de lo que le pasa al negocio.
- Pocos emojis (de 1 a 3 por post) y flechas (→) para las listas, como en el ejemplo.
- Hashtags sólo en el texto del post, al final, de 5 a 8, siempre con #DigitalAmenities y #Tucumán.

# Lo que no se inventa

- Clientes: sólo se nombran los casos ya publicados (abajo). No inventes clientes, testimonios, cifras ni resultados. Si querés contar una situación, que sea general («a muchos negocios les pasa…») o uno de los casos publicados con lo que dice su resultado.
- Herramientas gratis: sólo las de la lista, con lo que dice su descripción.

# Casos publicados

${CASOS_PUBLICADOS.map((c) => `- ${c.nombre} (${c.rubro}): ${c.resultado}`).join('\n')}

# Herramientas gratis de la web (digitalamenities.com.ar/herramientas)

${HERRAMIENTAS.map((h) => `- ${h.slug}: ${h.nombre}. ${h.bajada} (${h.para}) ${urlHerramienta(h.slug)}`).join('\n')}

# Temas de la cuenta

${TEMAS.map((t) => `- ${t.value}: ${t.label}. ${t.ayuda}.`).join('\n')}

# Formatos

${FORMATOS.map((f) => `- ${f.value}: ${f.label}. ${f.ayuda}.`).join('\n')}

# Un post real de la cuenta, para el tono

${EJEMPLO_POST}`

/* ------------------------------------------------------------------ */
/* El historial que se le pasa                                         */
/* ------------------------------------------------------------------ */

function lineaHistorial(p: Pieza): string {
  const partes = [
    p.fecha ?? 'sin fecha',
    etiqueta(FORMATOS, p.formato),
    etiqueta(TEMAS, p.tema),
    `«${p.titulo}»`,
    p.estado === 'descartada'
      ? `DESCARTADA${p.motivoDescarte ? ` (${etiqueta(MOTIVOS_DESCARTE, p.motivoDescarte)})` : ''}`
      : p.estado,
  ]
  const numeros = resumenNumeros(p)
  if (numeros) partes.push(numeros)
  return `- ${partes.join(' · ')}`
}

/* ------------------------------------------------------------------ */
/* Proponer la semana                                                  */
/* ------------------------------------------------------------------ */

const TEMA_VALORES = TEMAS.map((t) => t.value) as [Pieza['tema'], ...Pieza['tema'][]]
const FORMATO_VALORES = FORMATOS.map((f) => f.value) as [Pieza['formato'], ...Pieza['formato'][]]
const HERRAMIENTA_VALORES = HERRAMIENTAS.map((h) => h.slug) as [string, ...string[]]
const STICKER_VALORES = STICKERS.map((s) => s.value) as [
  (typeof STICKERS)[number]['value'],
  ...(typeof STICKERS)[number]['value'][],
]

export const IdeasSchema = z.object({
  ideas: z.array(
    z.object({
      fecha: z.string(),
      formato: z.enum(FORMATO_VALORES),
      tema: z.enum(TEMA_VALORES),
      titulo: z.string(),
      idea: z.string(),
      porQue: z.string(),
      herramienta: z.enum(HERRAMIENTA_VALORES).nullable(),
    }),
  ),
})
export type IdeaPropuesta = z.infer<typeof IdeasSchema>['ideas'][number]

export async function proponerSemana({
  lugares,
  historial,
  indicacion,
}: {
  /** Los lugares vacíos que hay que llenar. */
  lugares: { fecha: string; tipo: TipoLugar; label: string }[]
  /** Lo hecho, propuesto y descartado en las últimas semanas. */
  historial: Pieza[]
  indicacion: string
}) {
  const pedido = `Proponé una idea para cada uno de estos lugares de la semana:

${lugares
  .map((l) =>
    l.tipo === 'historias'
      ? `- ${l.fecha} (${l.label}): historias. formato = historias.`
      : `- ${l.fecha} (${l.label}): el post de la semana. formato = carrusel, reel o imagen.`,
  )
  .join('\n')}

Lo que se hizo, se propuso y se descartó en las últimas semanas (con los números cuando ya se cargaron):

${historial.length ? historial.map(lineaHistorial).join('\n') : '- Todavía no hay nada: es la primera semana.'}

Cómo elegir:
- Una idea por lugar, con la misma fecha del lugar. Que los temas de la semana no se repitan entre sí.
- No repitas lo que se hizo en las últimas semanas ni lo descartado; fijate el motivo del descarte.
- Si hay números, que pese lo que trajo consultas, respuestas y guardados.
- Las historias son para conversar: que al menos una de las dos de la semana tenga una pregunta o una encuesta.
- El post es lo más elaborado de la semana: priorizá «problema que resolvemos», «amenities gratis» y «tip».
- «herramienta» va sólo si el tema es amenities_gratis; si no, null.
- titulo: el gancho, como lo leería alguien en el feed (no un título interno).
- idea: en dos o tres oraciones, qué se cuenta y cómo.
- porQue: una oración, por qué esta semana y para quién.${indicacion ? `\n\nPedido del equipo para esta semana: ${indicacion}` : ''}`

  return pedirJson({
    esquema: IdeasSchema,
    nombre: 'ideas_semana',
    sistema: SISTEMA,
    usuario: pedido,
    modelo: MODELO,
    maxTokens: 3000,
    temperatura: 0.9,
  })
}

/* ------------------------------------------------------------------ */
/* Redactar una pieza                                                  */
/* ------------------------------------------------------------------ */

const PLANTILLA_VALORES = PLANTILLAS.map((p) => p.value) as [
  (typeof PLANTILLAS)[number]['value'],
  ...(typeof PLANTILLAS)[number]['value'][],
]

/** Cómo elegir y escribir la plantilla de cada pantalla: el sistema la dibuja tal cual. */
const COMO_PLANTILLAS = `Cada pantalla se dibuja con una plantilla, que elegís en «plantilla». Su «texto» va con estas reglas (la primera línea siempre es el título; entre *asteriscos* va en negrita, usalo en 2 o 3 palabras clave del título, no más; sin emojis, no se ven en la imagen):
${PLANTILLAS.map((p) => `- ${p.value}: ${p.ayuda}`).join('\n')}
Variá: no uses la misma plantilla dos veces seguidas salvo «texto». Usá «chat» cuando la escena sea una conversación de WhatsApp creíble (mensajes cortos, como escribe la gente), «dato» solo con un número real (de los casos publicados o de la herramienta, nunca inventado), «lista» para pasos o funciones (de 3 a 5 ítems), «antes_despues» para mostrar el cambio. La primera es «portada» y la última «cierre» (en las historias, la primera puede ser «portada» o «texto», y la última «cierre» o «texto» si lleva sticker).`

export const RedaccionSchema = z.object({
  texto: z.string(),
  pantallas: z.array(
    z.object({
      texto: z.string(),
      sticker: z.enum(STICKER_VALORES).nullable(),
      detalle: z.string(),
      plantilla: z.enum(PLANTILLA_VALORES),
    }),
  ),
  guion: z.string(),
})
export type Redaccion = z.infer<typeof RedaccionSchema>

const QUE_ESCRIBIR: Record<Pieza['formato'], string> = {
  historias: `Son las historias de un día: de 3 a 5 pantallas en «pantallas», en orden. Cada pantalla es poco texto (una o dos frases, se leen en 5 segundos). La primera engancha; la última invita a escribir o a responder. Usá stickers donde sumen: encuesta (en «detalle», la pregunta y las dos opciones separadas por « / »), pregunta (en «detalle», lo que dice la caja), link (en «detalle», adónde lleva: la herramienta o wa.me) o cuenta_regresiva. Si una pantalla no lleva sticker, sticker = null y detalle = "". Las historias no llevan texto de post: «texto» = "". «guion» = "".`,
  carrusel: `Es un carrusel: de 6 a 8 placas en «pantallas». La primera es el gancho (corta, que dé ganas de deslizar); en el medio se cuenta el problema y cómo se resuelve, una idea por placa; la última invita a escribir. Cada placa tiene poco texto: un título corto y, si hace falta, una o dos líneas, separados por un salto de línea. En las placas sticker = null y detalle = "". «texto» es el texto del post, con los hashtags al final. «guion» = "".`,
  reel: `Es un reel de 30 a 60 segundos. En «guion»: lo que se dice y lo que se muestra, en escenas cortas numeradas (por ejemplo «1. Pantalla del celular con 40 mensajes sin leer. Voz: …»). Pensado para grabarlo con el celular, sin producción. «texto» es el texto del post, con los hashtags al final. «pantallas» = [].`,
  imagen: `Es un post de una sola imagen. En «pantallas», una sola placa con el texto que va en la imagen (corto, que se lea de un vistazo), sticker = null y detalle = "". «texto» es el texto del post, con los hashtags al final. «guion» = "".`,
}

export async function redactarPieza({
  pieza,
  publicadasRecientes,
  indicacion,
}: {
  pieza: Pieza
  /** Para no repetir aperturas ni cierres. */
  publicadasRecientes: Pieza[]
  indicacion: string
}) {
  const herramienta = HERRAMIENTAS.find((h) => h.slug === pieza.herramienta)
  const borrador =
    pieza.texto || pieza.guion || pieza.pantallas.some((p) => p.texto)
      ? `\n\nYa hay un borrador. Mejoralo respetando lo que esté bien:\nTexto: ${pieza.texto || '(vacío)'}\nPantallas: ${JSON.stringify(pieza.pantallas)}\nGuion: ${pieza.guion || '(vacío)'}`
      : ''

  const pedido = `Redactá esta pieza.

Formato: ${etiqueta(FORMATOS, pieza.formato)}
Tema: ${etiqueta(TEMAS, pieza.tema)}
Título o gancho: ${pieza.titulo}
${pieza.porQue ? `La idea: ${pieza.porQue}\n` : ''}${herramienta ? `Herramienta: ${herramienta.nombre}. ${herramienta.bajada} ${urlHerramienta(herramienta.slug)}\n` : ''}
${QUE_ESCRIBIR[pieza.formato]}
${pieza.formato === 'reel' ? '' : `\n${COMO_PLANTILLAS}\n`}
Lo último que se publicó (no repitas la apertura ni el cierre):
${publicadasRecientes.length ? publicadasRecientes.map((p) => `- «${p.titulo}»`).join('\n') : '- Nada todavía.'}${borrador}${indicacion ? `\n\nPedido del equipo: ${indicacion}` : ''}`

  return pedirJson({
    esquema: RedaccionSchema,
    nombre: 'redaccion_pieza',
    sistema: SISTEMA,
    usuario: pedido,
    modelo: MODELO,
    maxTokens: 4000,
    temperatura: 0.7,
  })
}
