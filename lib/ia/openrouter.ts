/**
 * Pedirle al modelo un JSON con forma fija, por OpenRouter.
 *
 * Es la misma llamada que `lib/propuesta/openrouter.ts`, pero sin atarse a
 * un esquema: la usa Contenido y la puede usar cualquier pantalla nueva que
 * necesite IA. Propuestas sigue con la suya para no tocar algo que anda.
 *
 * Las mismas reglas para los esquemas (ver `lib/propuesta/schema.ts`): nada
 * de `.optional()` ni de `.min()`/`.max()`; la ausencia va como '', [] o null.
 */

import 'server-only'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const URL_OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions'

export type CodigoErrorIA = 'sin_clave' | 'sin_saldo' | 'sin_estructura' | 'limite' | 'proveedor'

export class ErrorIA extends Error {
  constructor(
    readonly codigo: CodigoErrorIA,
    /** Lo que se le muestra a quien está usando la pantalla. */
    readonly parausuario: string,
    /** Lo que va al log del servidor. Nunca se muestra. */
    readonly detalle?: unknown,
  ) {
    super(parausuario)
    this.name = 'ErrorIA'
  }
}

export interface UsoIA {
  entrada: number
  salida: number
}

function aJsonSchema(esquema: z.ZodType): Record<string, unknown> {
  const { $schema, ...resto } = z.toJSONSchema(esquema, {
    target: 'draft-2020-12',
  }) as Record<string, unknown>
  void $schema
  return resto
}

/** Traduce un rechazo del proveedor a algo que se pueda mostrar. */
async function controlar(respuesta: Response) {
  if (!respuesta.ok) {
    const cuerpo = await respuesta.text().catch(() => '')
    if (respuesta.status === 401 || respuesta.status === 403) {
      throw new ErrorIA('sin_clave', 'OpenRouter rechazó la clave. Hay que revisarla.', cuerpo)
    }
    if (respuesta.status === 429) {
      throw new ErrorIA(
        'limite',
        'OpenRouter está limitando las consultas. Probá de nuevo en un minuto.',
        cuerpo,
      )
    }
    // 402 no se arregla esperando: sin crédito no va a andar nunca.
    if (respuesta.status === 402) {
      throw new ErrorIA(
        'sin_saldo',
        'No hay saldo en OpenRouter. Hay que cargar crédito en openrouter.ai.',
        cuerpo,
      )
    }
    throw new ErrorIA(
      'proveedor',
      'El servicio de IA no respondió bien. Probá de nuevo en un rato.',
      `${respuesta.status} ${cuerpo}`,
    )
  }
}

export async function pedirJson<S extends z.ZodType>({
  esquema,
  nombre,
  sistema,
  usuario,
  modelo,
  maxTokens = 6000,
  temperatura = 0.7,
}: {
  esquema: S
  /** Nombre del esquema para el proveedor: letras, números y guiones bajos. */
  nombre: string
  sistema: string
  usuario: string
  modelo?: string
  maxTokens?: number
  temperatura?: number
}): Promise<{ datos: z.infer<S>; uso: UsoIA; modelo: string }> {
  const clave = process.env.OPENROUTER_API_KEY
  if (!clave) {
    throw new ErrorIA(
      'sin_clave',
      'Falta configurar la clave de OpenRouter. Avisale a quien administra el sistema.',
    )
  }
  const elegido = modelo || process.env.OPENROUTER_MODEL || 'anthropic/claude-sonnet-5'

  const respuesta = await fetch(URL_OPENROUTER, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${clave}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://admin.digitalamenities.com.ar',
      'X-Title': 'Digital Amenities · Centro de Control',
    },
    body: JSON.stringify({
      model: elegido,
      messages: [
        { role: 'system', content: sistema },
        { role: 'user', content: usuario },
      ],
      max_tokens: maxTokens,
      temperature: temperatura,
      response_format: {
        type: 'json_schema',
        json_schema: { name: nombre, strict: true, schema: aJsonSchema(esquema) },
      },
    }),
  })

  await controlar(respuesta)

  const json = (await respuesta.json()) as {
    choices?: { message?: { content?: string } }[]
    usage?: { prompt_tokens?: number; completion_tokens?: number }
    error?: unknown
  }

  const contenido = json.choices?.[0]?.message?.content
  if (!contenido) {
    throw new ErrorIA('sin_estructura', 'La IA no devolvió nada. Probá de nuevo.', json.error ?? json)
  }

  // Se revalida acá y no se confía en `strict`: el cumplimiento depende del
  // proveedor que termine sirviendo el modelo.
  let crudo: unknown
  try {
    crudo = JSON.parse(contenido)
  } catch (e) {
    throw new ErrorIA('sin_estructura', 'La IA devolvió algo que no se pudo leer. Probá de nuevo.', {
      e,
      contenido: contenido.slice(0, 500),
    })
  }
  const validado = esquema.safeParse(crudo)
  if (!validado.success) {
    throw new ErrorIA(
      'sin_estructura',
      'La IA devolvió algo incompleto. Probá de nuevo.',
      validado.error.issues.slice(0, 5),
    )
  }

  return {
    datos: validado.data,
    uso: {
      entrada: json.usage?.prompt_tokens ?? 0,
      salida: json.usage?.completion_tokens ?? 0,
    },
    modelo: elegido,
  }
}

/**
 * Una charla, con la respuesta como texto a medida que llega.
 *
 * `material` va marcado para que el proveedor lo recuerde unos minutos: en
 * una charla se repite entero en cada pregunta y así cuesta una fracción.
 */
export async function responderEnVivo({
  modelo,
  sistema,
  material,
  mensajes,
  maxTokens = 4000,
  senal,
}: {
  modelo: string
  sistema: string
  material: string
  mensajes: { role: 'user' | 'assistant'; content: string }[]
  maxTokens?: number
  /** Si quien pregunta corta, se corta también con el proveedor. */
  senal?: AbortSignal
}): Promise<ReadableStream<Uint8Array>> {
  const clave = process.env.OPENROUTER_API_KEY
  if (!clave) {
    throw new ErrorIA(
      'sin_clave',
      'Falta configurar la clave de OpenRouter. Avisale a quien administra el sistema.',
    )
  }
  const respuesta = await fetch(URL_OPENROUTER, {
    method: 'POST',
    signal: senal,
    headers: {
      Authorization: `Bearer ${clave}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://admin.digitalamenities.com.ar',
      'X-Title': 'Digital Amenities · Centro de Control',
    },
    body: JSON.stringify({
      model: modelo,
      stream: true,
      max_tokens: maxTokens,
      messages: [
        {
          role: 'system',
          content: [
            { type: 'text', text: sistema },
            { type: 'text', text: material, cache_control: { type: 'ephemeral' } },
          ],
        },
        ...mensajes,
      ],
    }),
  })
  await controlar(respuesta)
  if (!respuesta.body) throw new ErrorIA('proveedor', 'La IA no devolvió nada. Probá de nuevo.')

  const salida = new TextEncoder()
  let resto = ''
  return respuesta.body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).pipeThrough(
    new TransformStream<string, Uint8Array>({
      transform(trozo, control) {
        const lineas = (resto + trozo).split('\n')
        resto = lineas.pop() ?? ''
        for (const linea of lineas) {
          // Las que empiezan con «:» son avisos de que sigue trabajando.
          if (!linea.startsWith('data:')) continue
          const dato = linea.slice(5).trim()
          if (!dato || dato === '[DONE]') continue
          const j = JSON.parse(dato) as {
            error?: unknown
            choices?: { delta?: { content?: string }; finish_reason?: string | null }[]
            usage?: { prompt_tokens?: number; completion_tokens?: number }
          }
          if (j.error) {
            console.error('[ia/en-vivo]', j.error)
            control.error(new Error('El proveedor cortó la respuesta'))
            return
          }
          const texto = j.choices?.[0]?.delta?.content
          if (texto) control.enqueue(salida.encode(texto))
          if (j.choices?.[0]?.finish_reason === 'length') {
            control.enqueue(salida.encode('\n\n(La respuesta se cortó por larga. Pedime que siga.)'))
          }
          if (j.usage) {
            console.log(`[ia/en-vivo] ${modelo} · ${j.usage.prompt_tokens} in / ${j.usage.completion_tokens} out`)
          }
        }
      },
    }),
  )
}

/** La respuesta HTTP para un error de una ruta de IA: el detalle al log, una frase a la pantalla. */
export function respuestaDeErrorIA(e: unknown, etiqueta: string, queFallo: string) {
  if (e instanceof ErrorIA) {
    console.error(`[${etiqueta}] ${e.codigo}:`, e.detalle ?? e.message)
    const status =
      e.codigo === 'sin_clave' ? 500
      : e.codigo === 'sin_saldo' ? 402
      : e.codigo === 'limite' ? 429
      : e.codigo === 'sin_estructura' ? 422
      : 502
    return NextResponse.json({ codigo: e.codigo, error: e.parausuario }, { status })
  }
  console.error(`[${etiqueta}] inesperado:`, e)
  return NextResponse.json({ codigo: 'inesperado', error: `Algo falló al ${queFallo}.` }, { status: 500 })
}
