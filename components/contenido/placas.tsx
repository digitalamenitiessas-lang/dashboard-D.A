'use client'

/**
 * La vista previa de cada placa o historia, y lo que se hace con las
 * imágenes: bajarlas (una o todas en un .zip) y compartirlas desde el
 * celular a Instagram. Las dibuja `app/api/contenido/placa`.
 */

import * as React from 'react'
import { Download, Expand, Loader2, Share2 } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { armarZip } from '@/lib/zip'
import {
  ESPACIO_STICKER,
  SEGURO_HISTORIA,
  STICKERS,
  TAMANO,
  etiqueta,
  urlPlaca,
  type MarcoPlaca,
  type Pantalla,
} from '@/lib/contenido/datos'

/** El valor, recién cuando deja de cambiar por un rato: para no dibujar en cada tecla. */
export function useQuieto<T>(valor: T, ms = 700): T {
  const [quieto, setQuieto] = React.useState(valor)
  React.useEffect(() => {
    const t = setTimeout(() => setQuieto(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return quieto
}

function nombreArchivo(pantalla: Pantalla, i: number): string {
  const base = (pantalla.texto.split('\n')[0] ?? '')
    .replace(/\*/g, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return `${String(i + 1).padStart(2, '0')}${base ? `-${base}` : ''}.png`
}

async function traer(url: string): Promise<Blob> {
  // La misma URL que la vista previa: casi siempre sale de la caché.
  const res = await fetch(url)
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(j.error ?? `Error ${res.status}`)
  }
  return res.blob()
}

function bajar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Si este navegador puede mandar imágenes a otra app (el celular, sobre todo). */
function useComparteArchivos(): boolean {
  const [puede, setPuede] = React.useState(false)
  React.useEffect(() => {
    try {
      const prueba = new File([new Uint8Array(1)], 'x.png', { type: 'image/png' })
      setPuede(typeof navigator.canShare === 'function' && navigator.canShare({ files: [prueba] }))
    } catch {
      setPuede(false)
    }
  }, [])
  return puede
}

/**
 * Compartir pide que el toque sea reciente: si traer las imágenes tarda,
 * el navegador lo rechaza. En ese caso quedan guardadas y el segundo toque
 * comparte al instante.
 */
function useCompartir() {
  const listos = React.useRef(new Map<string, File>())
  const [ocupado, setOcupado] = React.useState(false)

  async function compartir(items: { url: string; nombre: string }[], texto: string | null) {
    if (ocupado) return
    setOcupado(true)
    try {
      if (texto) {
        await navigator.clipboard.writeText(texto).catch(() => undefined)
      }
      const archivos: File[] = []
      for (const it of items) {
        let f = listos.current.get(it.url)
        if (!f) {
          f = new File([await traer(it.url)], it.nombre, { type: 'image/png' })
          listos.current.set(it.url, f)
        }
        archivos.push(f)
      }
      try {
        await navigator.share({ files: archivos })
        if (texto) toast.success('El texto del post quedó copiado', { description: 'Pegalo en Instagram.' })
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        if (e instanceof DOMException && e.name === 'NotAllowedError') {
          toast('Ya están listas', { description: 'Tocá Compartir de nuevo.' })
          return
        }
        throw e
      }
    } catch (e) {
      toast.error('No se pudo compartir', { description: e instanceof Error ? e.message : String(e) })
    } finally {
      setOcupado(false)
    }
  }

  return { compartir, ocupado }
}

/* ------------------------------------------------------------------ */
/* Vista previa de una pantalla                                        */
/* ------------------------------------------------------------------ */

export function VistaPlaca({
  marco,
  pantalla,
  indice,
  total,
}: {
  marco: MarcoPlaca
  pantalla: Pantalla
  indice: number
  total: number
}) {
  const tamano = TAMANO[marco.formato]
  const url = useQuieto(urlPlaca(marco, pantalla, indice, total))
  const [cargando, setCargando] = React.useState(true)
  const [fallo, setFallo] = React.useState(false)
  const { compartir, ocupado } = useCompartir()
  const comparte = useComparteArchivos()

  React.useEffect(() => {
    setCargando(true)
    setFallo(false)
  }, [url])

  if (!tamano) return null
  const historia = marco.formato === 'historias'
  const vacia = !pantalla.texto.trim()

  return (
    <div className="flex w-full flex-col gap-1.5">
      <div
        className="relative overflow-hidden rounded-lg border border-white/10 bg-black/40"
        style={{ aspectRatio: `${tamano.ancho} / ${tamano.alto}` }}
      >
        {vacia ? (
          <div className="absolute inset-0 grid place-items-center p-3 text-center text-[11px] text-muted-foreground">
            Escribí el texto para ver la placa
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={url}
            src={url}
            alt={`Vista previa ${indice + 1}`}
            className={cn('size-full object-cover transition-opacity', cargando && 'opacity-40')}
            onLoad={() => setCargando(false)}
            onError={() => {
              setCargando(false)
              setFallo(true)
            }}
          />
        )}
        {cargando && !vacia ? (
          <Loader2 className="absolute top-2 right-2 size-4 animate-spin text-muted-foreground" />
        ) : null}
        {fallo ? (
          <div className="absolute inset-0 grid place-items-center bg-black/70 p-3 text-center text-[11px] text-red-200">
            No se pudo dibujar. Probá recargar.
          </div>
        ) : null}
        {/* Dónde va el sticker: solo en la vista previa, no en la imagen. */}
        {historia && pantalla.sticker && !vacia ? (
          <div
            className="absolute inset-x-[8%] grid place-items-center rounded-md border border-dashed border-neon-cyan/70 bg-neon-cyan/10 p-1 text-center text-[10px] leading-tight text-neon-cyan"
            style={{
              top: `${((tamano.alto - SEGURO_HISTORIA.abajo - ESPACIO_STICKER) / tamano.alto) * 100}%`,
              height: `${(ESPACIO_STICKER / tamano.alto) * 100}%`,
            }}
          >
            {etiqueta(STICKERS, pantalla.sticker)}
            {pantalla.detalle ? `: ${pantalla.detalle}` : ''}
          </div>
        ) : null}
      </div>
      {!vacia ? (
        <div className="flex items-center justify-end gap-0.5">
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Ver grande"
            nativeButton={false}
            render={<a href={url} target="_blank" rel="noreferrer" />}
          >
            <Expand />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Descargar"
            onClick={() =>
              void traer(url)
                .then((b) => bajar(b, nombreArchivo(pantalla, indice)))
                .catch((e) => toast.error('No se pudo bajar', { description: String(e?.message ?? e) }))
            }
          >
            <Download />
          </Button>
          {comparte ? (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Compartir esta"
              disabled={ocupado}
              onClick={() => void compartir([{ url, nombre: nombreArchivo(pantalla, indice) }], null)}
            >
              <Share2 />
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Todas juntas                                                        */
/* ------------------------------------------------------------------ */

export function AccionesPlacas({
  marco,
  pantallas,
  textoPost,
  titulo,
  sucio,
}: {
  marco: MarcoPlaca
  pantallas: Pantalla[]
  /** El texto que va debajo del post; se copia al compartir. Null en historias. */
  textoPost: string | null
  titulo: string
  sucio: boolean
}) {
  const [bajando, setBajando] = React.useState(false)
  const { compartir, ocupado } = useCompartir()
  const comparte = useComparteArchivos()
  const items = pantallas
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.texto.trim())
    .map(({ p, i }) => ({
      url: urlPlaca(marco, p, i, pantallas.length),
      nombre: nombreArchivo(p, i),
    }))
  if (!TAMANO[marco.formato] || items.length === 0) return null

  async function bajarTodo() {
    setBajando(true)
    try {
      if (items.length === 1) {
        bajar(await traer(items[0].url), items[0].nombre)
        return
      }
      const archivos = await Promise.all(
        items.map(async (it) => ({
          nombre: it.nombre,
          datos: new Uint8Array(await (await traer(it.url)).arrayBuffer()),
        })),
      )
      const base =
        titulo
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 50) || 'placas'
      bajar(armarZip(archivos), `${base}.zip`)
    } catch (e) {
      toast.error('No se pudieron bajar', { description: e instanceof Error ? e.message : String(e) })
    } finally {
      setBajando(false)
    }
  }

  const historia = marco.formato === 'historias'
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-white/5 bg-white/[0.03] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => void bajarTodo()} disabled={bajando}>
          {bajando ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Download data-icon="inline-start" />}
          {items.length === 1 ? 'Descargar PNG' : `Descargar las ${items.length} (.zip)`}
        </Button>
        {comparte ? (
          <Button
            size="sm"
            onClick={() => void compartir(items, textoPost?.trim() ? textoPost : null)}
            disabled={ocupado}
          >
            {ocupado ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Share2 data-icon="inline-start" />}
            Compartir a Instagram
          </Button>
        ) : null}
        {sucio ? <span className="text-xs text-amber-300">Lo que ves no está guardado todavía.</span> : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {historia
          ? comparte
            ? 'Desde el celu: compartí las historias de a una con el botón de cada pantalla y, en Instagram, agregá el sticker en el recuadro marcado.'
            : 'Bajalas y subilas desde el celu, de a una. El sticker se agrega en Instagram, en el recuadro marcado en la vista previa.'
          : comparte
            ? 'Compartir manda las imágenes a Instagram y deja copiado el texto del post para pegarlo.'
            : 'Desde la compu: bajá el .zip y subilo con Meta Business Suite, o abrí esta pieza en el celu para compartirla directo.'}
      </p>
    </div>
  )
}
