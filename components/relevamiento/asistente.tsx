'use client'

import * as React from 'react'
import { ArrowUp, Copy, MessageCircle, RotateCcw, Square } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import type { Mensaje } from '@/lib/relevamiento/asistente'

const SUGERENCIAS = [
  '¿Cuáles son los hallazgos más graves y de dónde salen?',
  '¿Qué falta relevar y quién lo puede responder?',
  '¿Qué hay que hacer primero y por qué?',
  'Armame un resumen de un minuto para contarle al cliente.',
]
/** Lo que se manda de la charla: lo reciente alcanza para seguir el hilo. */
const TOPE_MENSAJES = 20

const leer = (clave: string): Mensaje[] => {
  try {
    const m = JSON.parse(localStorage.getItem(clave) ?? '[]') as unknown
    return Array.isArray(m) ? (m as Mensaje[]) : []
  } catch {
    return []
  }
}

const claveCharla = (id: string) => `asistente:${id}`

/** Para no dejar la charla en una computadora compartida. */
export function olvidarCharla(id: string) {
  try {
    localStorage.removeItem(claveCharla(id))
  } catch {
    // Sin acceso al almacenamiento tampoco hay nada guardado.
  }
}

export function Asistente({
  relevamientoId,
  charla = relevamientoId ?? '',
  sinSubir = 0,
  ruta = '/api/relevamiento/asistente',
  titulo = 'Asistente del relevamiento',
  descripcion = 'Responde con lo que está cargado, también lo interno. Es para el equipo, no para mostrarle al cliente.',
  sugerencias = SUGERENCIAS,
  boton,
  separar,
  pie,
}: {
  relevamientoId?: string
  /** Con qué nombre se guarda la charla en este navegador. */
  charla?: string
  sinSubir?: number
  ruta?: string
  titulo?: string
  descripcion?: string
  sugerencias?: string[]
  /** Otro botón para abrirlo, en lugar del flotante. */
  boton?: (abrir: () => void) => React.ReactNode
  /**
   * Saca de una respuesta lo que no es texto y dice qué dibujar en su lugar.
   * `cambiar` reescribe la respuesta guardada.
   */
  separar?: (respuesta: string, cambiar: (t: string) => void) => { texto: string; extra: React.ReactNode }
  /** Lo que va arriba del cuadro para escribir. */
  pie?: React.ReactNode
}) {
  const clave = claveCharla(charla)
  const [abierto, setAbierto] = React.useState(false)
  const [mensajes, setMensajes] = React.useState<Mensaje[]>([])
  const [texto, setTexto] = React.useState('')
  const [escribiendo, setEscribiendo] = React.useState(false)
  const corte = React.useRef<AbortController | null>(null)
  const lista = React.useRef<HTMLDivElement>(null)

  const abrir = () => {
    setMensajes(leer(clave))
    setAbierto(true)
  }

  React.useEffect(() => () => corte.current?.abort(), [])

  React.useEffect(() => {
    // El panel se monta un instante después de abrirse.
    const cuadro = requestAnimationFrame(() => {
      const l = lista.current
      if (l) l.scrollTop = l.scrollHeight
    })
    return () => cancelAnimationFrame(cuadro)
  }, [mensajes.length, abierto])

  // Al terminar pueden aparecer cosas debajo del texto: se muestran, salvo que
  // la persona haya subido a releer.
  React.useEffect(() => {
    const l = lista.current
    if (!escribiendo && l && l.scrollHeight - l.scrollTop - l.clientHeight < 600) l.scrollTop = l.scrollHeight
  }, [escribiendo])

  const persistir = (m: Mensaje[]) => {
    try {
      localStorage.setItem(clave, JSON.stringify(m.slice(-60)))
    } catch {
      // Sin lugar en el navegador la charla sigue, solo que no queda guardada.
    }
  }

  const guardar = (m: Mensaje[]) => {
    setMensajes(m)
    persistir(m)
  }

  const cambiar = (i: number, t: string) =>
    setMensajes((antes) => {
      const m = antes.map((x, k) => (k === i ? { ...x, texto: t } : x))
      persistir(m)
      return m
    })

  const preguntar = async (pregunta: string) => {
    const p = pregunta.trim()
    if (!p || escribiendo) return
    const antes = mensajes
    const conPregunta: Mensaje[] = [...antes, { rol: 'usuario', texto: p }]
    setMensajes(conPregunta)
    setTexto('')
    setEscribiendo(true)
    const control = new AbortController()
    corte.current = control
    let respuesta = ''
    try {
      const enviar = conPregunta.slice(-TOPE_MENSAJES)
      while (enviar[0].rol !== 'usuario') enviar.shift()
      const r = await fetch(ruta, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: relevamientoId, mensajes: enviar }),
        signal: control.signal,
      })
      if (!r.ok || !r.body) {
        const j = (await r.json().catch(() => ({}))) as { error?: string }
        throw new Error(j.error ?? 'No se pudo responder. Probá de nuevo.')
      }
      const lector = r.body.pipeThrough(new TextDecoderStream()).getReader()
      for (;;) {
        const { done, value } = await lector.read()
        if (done) break
        respuesta += value
        const l = lista.current
        const alFinal = !!l && l.scrollHeight - l.scrollTop - l.clientHeight < 80
        setMensajes([...conPregunta, { rol: 'asistente', texto: respuesta }])
        // Si subió a releer, no se lo arrastra hacia abajo.
        if (alFinal) requestAnimationFrame(() => l.scrollTo({ top: l.scrollHeight }))
      }
      if (!respuesta) throw new Error('La IA no devolvió nada. Probá de nuevo.')
    } catch (e) {
      if (!control.signal.aborted) {
        toast.error(
          respuesta
            ? 'La respuesta se cortó antes de terminar.'
            : e instanceof Error && e.name !== 'TypeError'
              ? e.message
              : 'No hay conexión. Probá de nuevo.',
        )
      }
    }
    if (respuesta) guardar([...conPregunta, { rol: 'asistente', texto: respuesta }])
    else {
      // Sin respuesta, la pregunta vuelve al cuadro para no reescribirla.
      setMensajes(antes)
      setTexto(p)
    }
    setEscribiendo(false)
  }

  const ultimo = mensajes.at(-1)

  return (
    <>
      {boton ? (
        boton(abrir)
      ) : (
        <Button className="fixed right-4 bottom-4 z-40 h-11 shadow-lg print:hidden" onClick={abrir}>
          <MessageCircle /> Preguntar
        </Button>
      )}
      <Sheet open={abierto} onOpenChange={setAbierto}>
        <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
          <SheetHeader className="border-b pr-12">
            <SheetTitle>{titulo}</SheetTitle>
            <SheetDescription>{descripcion}</SheetDescription>
          </SheetHeader>

          <div ref={lista} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4" aria-live="polite" aria-busy={escribiendo}>
            {mensajes.length === 0 ? (
              <div className="flex flex-col items-start gap-2">
                {sugerencias.map((s) => (
                  <Button key={s} variant="outline" className="h-auto py-2 text-left whitespace-normal" onClick={() => preguntar(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            ) : null}
            {mensajes.map((m, i) => {
              const enCurso = escribiendo && i === mensajes.length - 1
              const partes =
                m.rol === 'asistente' && separar
                  ? separar(m.texto, (t) => cambiar(i, t))
                  : { texto: m.texto, extra: null }
              return m.rol === 'usuario' ? (
                <p key={i} className="max-w-[85%] self-end rounded-xl bg-muted px-3 py-2 break-words whitespace-pre-wrap">
                  {m.texto}
                </p>
              ) : (
                <div key={i} className="flex min-w-0 flex-col items-start gap-1">
                  <Texto texto={partes.texto} />
                  {enCurso || !partes.extra ? null : (
                    // Mientras llega otra respuesta no se envía nada: las dos escriben la charla.
                    <fieldset className="w-full min-w-0" disabled={escribiendo}>
                      {partes.extra}
                    </fieldset>
                  )}
                  {enCurso ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="-ml-2 text-muted-foreground"
                      onClick={() =>
                        navigator.clipboard.writeText(partes.texto).then(
                          () => toast.success('Respuesta copiada'),
                          () => toast.error('No se pudo copiar.'),
                        )
                      }
                    >
                      <Copy /> Copiar
                    </Button>
                  )}
                </div>
              )
            })}
            {escribiendo && ultimo?.rol === 'usuario' ? (
              <p className="animate-pulse text-muted-foreground">Leyendo el relevamiento…</p>
            ) : null}
          </div>

          {pie}
          <form
            className="flex flex-col gap-2 border-t p-4"
            onSubmit={(e) => {
              e.preventDefault()
              void preguntar(texto)
            }}
          >
            {sinSubir > 0 ? (
              <p className="text-xs text-amber-400">Hay cambios sin subir: todavía no los conoce.</p>
            ) : null}
            <div className="flex items-end gap-2">
              <Textarea
                autoFocus
                aria-label="Tu pregunta"
                placeholder={relevamientoId ? 'Preguntá sobre este relevamiento' : 'Preguntá sobre el informe'}
                className="max-h-40 min-h-11 flex-1 text-base sm:text-sm"
                maxLength={8000}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    void preguntar(texto)
                  }
                }}
              />
              {escribiendo ? (
                <Button type="button" size="icon" className="size-11" variant="outline" aria-label="Detener" onClick={() => corte.current?.abort()}>
                  <Square />
                </Button>
              ) : (
                <Button type="submit" size="icon" className="size-11" aria-label="Enviar" disabled={!texto.trim()}>
                  <ArrowUp />
                </Button>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>La charla queda en este navegador. Verificá los datos antes de usarlos.</span>
              {mensajes.length && !escribiendo ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => guardar([])}>
                  <RotateCcw /> Empezar de nuevo
                </Button>
              ) : null}
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </>
  )
}

/** El formato que se le pide a la IA: títulos, listas y negrita. Nada se inserta como HTML. */
function Texto({ texto }: { texto: string }) {
  return (
    <div className="flex w-full flex-col gap-1.5 leading-relaxed break-words">
      {texto.split('\n').map((linea, i) => {
        if (!linea.trim()) return null
        const titulo = /^#{1,6}\s+(.*)/.exec(linea)
        if (titulo) {
          return (
            <p key={i} className="mt-2 font-display text-base font-bold">
              {negritas(titulo[1])}
            </p>
          )
        }
        const item = /^(\s*)([-*•]|\d+[.)])\s+(.*)/.exec(linea)
        if (item) {
          return (
            <p key={i} className="flex gap-2" style={{ paddingLeft: Math.min(item[1].length, 6) * 6 }}>
              <span className="shrink-0 text-muted-foreground">{/\d/.test(item[2]) ? item[2] : '•'}</span>
              <span className="min-w-0">{negritas(item[3])}</span>
            </p>
          )
        }
        return <p key={i}>{negritas(linea)}</p>
      })}
    </div>
  )
}

const negritas = (t: string) =>
  t.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p))
