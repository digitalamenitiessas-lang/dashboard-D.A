'use client'

import * as React from 'react'
import { LoaderCircle, Mic, Square, Trash2, TriangleAlert, Upload } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { audios, type Datos, type Items } from '@/lib/relevamiento/datos'

/**
 * Audios de un relevamiento: se graban acá o se suben (los de WhatsApp
 * incluidos) y el servidor los transcribe. Lo que queda guardado es el
 * texto, no el audio (ver `lib/relevamiento/audio.ts`).
 *
 * A diferencia del resto de la pantalla, esto NO anda sin conexión: subir
 * necesita red. Una nota grabada sin red se pierde si falla la subida, y
 * por eso el error lo dice claro.
 */

const PARTE = 3 * 1024 * 1024
const str = (v: unknown) => (typeof v === 'string' ? v : '')

async function subir(
  archivo: Blob,
  nombre: string,
  relevamientoId: string,
  alAvanzar: (porcentaje: number) => void,
) {
  const subida = crypto.randomUUID()
  const partes = Math.max(1, Math.ceil(archivo.size / PARTE))
  for (let i = 0; i < partes; i++) {
    const cuerpo = archivo.slice(i * PARTE, (i + 1) * PARTE)
    let ultimo: unknown
    let ok = false
    // Una red floja corta partes sueltas: se reintenta esa sola.
    for (let intento = 0; intento < 4 && !ok; intento++) {
      try {
        const r = await fetch(`/api/relevamiento/audio?subida=${subida}&parte=${i}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: cuerpo,
        })
        if (r.ok) ok = true
        else {
          const j = (await r.json().catch(() => ({}))) as { error?: string }
          ultimo = new Error(j.error ?? `Error ${r.status}`)
          // Un 4xx no se arregla reintentando.
          if (r.status < 500) break
        }
      } catch (e) {
        ultimo = e
        await new Promise((listo) => setTimeout(listo, 1500 * (intento + 1)))
      }
    }
    if (!ok) throw ultimo instanceof Error ? ultimo : new Error('Se cortó la subida.')
    alAvanzar(Math.round(((i + 1) / partes) * 100))
  }
  const r = await fetch(`/api/relevamiento/audio?subida=${subida}&fin=1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: relevamientoId, nombre }),
  })
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { error?: string }
    throw new Error(j.error ?? `Error ${r.status}`)
  }
}

const reloj = (seg: number) =>
  `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`

export function VistaAudios({
  relevamientoId,
  items,
  guardar,
  sincronizar,
}: {
  relevamientoId: string
  items: Items
  guardar: (clave: string, cambios: Datos) => void
  sincronizar: () => Promise<void>
}) {
  const lista = audios(items)
  const [subiendo, setSubiendo] = React.useState<{ nombre: string; porcentaje: number } | null>(null)
  const [grabando, setGrabando] = React.useState<number | null>(null)
  const grabadora = React.useRef<MediaRecorder | null>(null)
  const entrada = React.useRef<HTMLInputElement>(null)

  // Mientras haya algo transcribiéndose se pregunta seguido: el avance lo
  // escribe el servidor y la vuelta normal es cada 20 segundos.
  const hayEnCurso = lista.some((a) => a.datos.estado === 'transcribiendo')
  React.useEffect(() => {
    if (!hayEnCurso) return
    const t = setInterval(() => void sincronizar(), 5000)
    return () => clearInterval(t)
  }, [hayEnCurso, sincronizar])

  // El reloj de la grabación.
  React.useEffect(() => {
    if (grabando === null) return
    const t = setInterval(() => setGrabando((s) => (s === null ? s : s + 1)), 1000)
    return () => clearInterval(t)
  }, [grabando === null]) // eslint-disable-line react-hooks/exhaustive-deps

  const mandar = async (archivo: Blob, nombre: string) => {
    setSubiendo({ nombre, porcentaje: 0 })
    try {
      await subir(archivo, nombre, relevamientoId, (porcentaje) =>
        setSubiendo({ nombre, porcentaje }),
      )
      toast.success('Audio subido. Se está transcribiendo.')
      await sincronizar()
    } catch (e) {
      toast.error(`No se pudo subir «${nombre}»: ${e instanceof Error ? e.message : 'sin conexión'}`)
    } finally {
      setSubiendo(null)
    }
  }

  const alElegir = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const archivos = [...(ev.target.files ?? [])]
    ev.target.value = ''
    for (const a of archivos) await mandar(a, a.name.replace(/\.[^.]+$/, ''))
  }

  const grabar = async () => {
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: true })
      const g = new MediaRecorder(flujo)
      const trozos: Blob[] = []
      g.ondataavailable = (e) => {
        if (e.data.size) trozos.push(e.data)
      }
      g.onstop = () => {
        flujo.getTracks().forEach((t) => t.stop())
        setGrabando(null)
        const hora = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
        void mandar(new Blob(trozos, { type: g.mimeType }), `Nota de voz ${hora}`)
      }
      g.start(1000)
      grabadora.current = g
      setGrabando(0)
    } catch {
      toast.error('No se pudo usar el micrófono. Revisá el permiso del navegador.')
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold">Audios</h2>
          <p className="text-sm text-muted-foreground text-pretty">
            Grabá una nota o subí audios de la reunión. Se transcriben solos y entran al análisis.
            Se guarda el texto, no el audio.
          </p>
        </div>
        <div className="flex gap-2">
          {grabando === null ? (
            <Button size="sm" onClick={grabar} disabled={!!subiendo}>
              <Mic /> Grabar
            </Button>
          ) : (
            <Button size="sm" variant="destructive" onClick={() => grabadora.current?.stop()}>
              <Square /> Parar · {reloj(grabando)}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => entrada.current?.click()}
            disabled={!!subiendo || grabando !== null}
          >
            <Upload /> Subir audio
          </Button>
          <input
            ref={entrada}
            type="file"
            accept="audio/*,video/mp4,video/webm,.opus,.ogg,.m4a"
            multiple
            hidden
            onChange={alElegir}
          />
        </div>
      </div>

      {subiendo ? (
        <p className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm" role="status">
          <LoaderCircle className="size-4 animate-spin" />
          Subiendo «{subiendo.nombre}» · {subiendo.porcentaje}%. No cierres la pestaña.
        </p>
      ) : null}

      {lista.length === 0 && !subiendo ? (
        <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Todavía no hay audios.
        </p>
      ) : null}

      {lista.map(({ clave, datos }) => {
        const estado = str(datos.estado)
        return (
          <article key={clave} className="rounded-xl border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate font-medium">{str(datos.nombre) || 'Audio'}</h3>
                <p className="text-xs text-muted-foreground">
                  {[
                    str(datos.autor),
                    str(datos.minutos) ? `hasta ${str(datos.minutos)} min` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                aria-label="Borrar audio"
                onClick={() => {
                  if (window.confirm('¿Borrar este audio y su transcripción?')) {
                    guardar(clave, { borrado: true })
                  }
                }}
              >
                <Trash2 />
              </Button>
            </div>

            {estado === 'transcribiendo' ? (
              <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <LoaderCircle className="size-4 animate-spin" />
                Transcribiendo{str(datos.avance) ? ` · tramo ${str(datos.avance)}` : ''}
              </p>
            ) : estado === 'error' ? (
              <p className="mt-2 flex items-center gap-2 text-sm text-destructive">
                <TriangleAlert className="size-4" />
                {str(datos.error) || 'No se pudo transcribir.'}
              </p>
            ) : (
              <details className="mt-2">
                <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                  Ver transcripción
                </summary>
                <p className="mt-2 text-sm whitespace-pre-wrap text-pretty">
                  {str(datos.transcripcion) || '(sin texto)'}
                </p>
              </details>
            )}
          </article>
        )
      })}
    </section>
  )
}
