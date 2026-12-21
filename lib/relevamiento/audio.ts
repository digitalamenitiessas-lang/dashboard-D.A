/**
 * De un audio subido a su transcripción.
 *
 * El recorrido: el navegador sube el archivo en partes a un temporal
 * (`app/api/relevamiento/audio`), y acá se lo pasa por ffmpeg para dejarlo
 * en MP3 mono liviano cortado en tramos de cuatro minutos, se transcribe
 * tramo por tramo con OpenRouter y se guarda el texto en el item `a:<id>`
 * del relevamiento.
 *
 * Por qué en tramos: el proveedor corta cada pedido a los 60 segundos, y
 * una reunión de una hora entera no entra. Cuatro minutos a 32 kbps son
 * ~1 MB y se transcriben en pocos segundos.
 *
 * El AUDIO NO SE GUARDA. Vive en el temporal del servicio mientras se
 * procesa y se borra al terminar, salga bien o mal: lo que queda es el
 * texto. Si la transcripción falla hay que volver a subirlo.
 *
 * Corre en el VPS, que es chico (ver DESPLIEGUE.md): ffmpeg va con un solo
 * hilo y los tramos se transcriben de a uno.
 */

import 'server-only'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'

const URL_STT = 'https://openrouter.ai/api/v1/audio/transcriptions'
const SEGUNDOS_POR_TRAMO = 240

export const rutaTemporal = (subida: string) => path.join(os.tmpdir(), `relev-${subida}.bin`)

function ffmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    p.stderr.on('data', (d: Buffer) => {
      err = (err + d.toString()).slice(-2000)
    })
    p.on('error', reject)
    p.on('close', (codigo) =>
      codigo === 0 ? resolve() : reject(new Error(`ffmpeg salió con ${codigo}: ${err.slice(-400)}`)),
    )
  })
}

async function transcribirTramo(archivo: string, clave: string): Promise<string> {
  const data = (await readFile(archivo)).toString('base64')
  let ultimo: unknown
  for (let intento = 0; intento < 3; intento++) {
    try {
      const r = await fetch(URL_STT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${clave}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://admin.digitalamenities.com.ar',
          'X-Title': 'Digital Amenities · Centro de Control',
        },
        body: JSON.stringify({
          model: process.env.RELEVAMIENTO_STT_MODEL || 'openai/whisper-large-v3',
          input_audio: { data, format: 'mp3' },
          language: 'es',
        }),
        signal: AbortSignal.timeout(120_000),
      })
      if (r.status === 401 || r.status === 403) throw new ErrorFinal('OpenRouter rechazó la clave.')
      if (r.status === 402) throw new ErrorFinal('No hay saldo en OpenRouter.')
      if (!r.ok) throw new Error(`${r.status} ${(await r.text().catch(() => '')).slice(0, 300)}`)
      const json = (await r.json()) as { text?: string }
      return (json.text ?? '').trim()
    } catch (e) {
      if (e instanceof ErrorFinal) throw e
      ultimo = e
      await new Promise((ok) => setTimeout(ok, 2000 * (intento + 1)))
    }
  }
  throw ultimo
}

/** Un error que reintentar no arregla, con un mensaje que se puede mostrar. */
class ErrorFinal extends Error {}

/**
 * Procesa un audio ya subido. No tira: el resultado, bueno o malo, queda
 * escrito en el item.
 */
export async function transcribirAudio({
  supabase,
  relevamientoId,
  clave,
  subida,
  base,
}: {
  supabase: SupabaseClient
  relevamientoId: string
  /** La clave del item, `a:<subida>`. */
  clave: string
  subida: string
  /** Lo que el item ya tiene (nombre, autor, creado). */
  base: Record<string, unknown>
}) {
  const guardar = (datos: Record<string, unknown>) =>
    supabase
      .from('relevamiento_items')
      .upsert(
        { relevamiento_id: relevamientoId, clave, datos: { ...base, ...datos } },
        { onConflict: 'relevamiento_id,clave' },
      )
      .then(({ error }) => {
        if (error) console.error('[relevamiento/audio] guardar:', error.message)
      })

  const origen = rutaTemporal(subida)
  let carpeta = ''
  try {
    const claveIA = process.env.OPENROUTER_API_KEY
    if (!claveIA) throw new ErrorFinal('Falta configurar la clave de OpenRouter.')

    carpeta = await mkdtemp(path.join(os.tmpdir(), 'relev-tramos-'))
    await ffmpeg([
      '-hide_banner', '-loglevel', 'error', '-threads', '1',
      '-i', origen,
      '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k',
      '-f', 'segment', '-segment_time', String(SEGUNDOS_POR_TRAMO),
      path.join(carpeta, 't-%04d.mp3'),
    ])
    const tramos = (await readdir(carpeta)).filter((f) => f.endsWith('.mp3')).sort()
    if (!tramos.length) throw new ErrorFinal('El archivo no tiene audio que se pueda leer.')

    const partes: string[] = []
    for (let i = 0; i < tramos.length; i++) {
      partes.push(await transcribirTramo(path.join(carpeta, tramos[i]), claveIA))
      if (tramos.length > 1) {
        await guardar({ estado: 'transcribiendo', avance: `${i + 1}/${tramos.length}` })
      }
    }
    const transcripcion = partes.filter(Boolean).join('\n\n')
    await guardar({
      estado: 'listo',
      transcripcion,
      // Cota superior: el último tramo suele ser más corto.
      minutos: String(Math.ceil((tramos.length * SEGUNDOS_POR_TRAMO) / 60)),
    })
  } catch (e) {
    console.error('[relevamiento/audio] transcribir:', e)
    await guardar({
      estado: 'error',
      error:
        e instanceof ErrorFinal
          ? e.message
          : 'No se pudo transcribir. Probá subirlo de nuevo.',
    })
  } finally {
    await rm(origen, { force: true }).catch(() => {})
    if (carpeta) await rm(carpeta, { recursive: true, force: true }).catch(() => {})
  }
}
