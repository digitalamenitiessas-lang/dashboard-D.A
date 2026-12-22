'use client'

import * as React from 'react'
import { Check, MessageSquarePlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import type { Items } from '@/lib/relevamiento/datos'
import type { Observacion } from '@/lib/relevamiento/compartido'
import { TIPOS, type Bloque } from '@/lib/relevamiento/informes'
import { createClient } from '@/lib/supabase/client'

const fecha = (iso: string) =>
  iso ? new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
const boton = 'inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm hover:bg-[#edf0f0] [&_svg]:size-4'
const caja = 'rounded-lg border border-[#e3c98a] bg-[#fff8e6] px-3 py-2 text-sm text-[#141414]'

/** Lo que se puede señalar dentro de un bloque. */
const elementosDe = (b?: Bloque) => [...new Set(b?.filas.map((f) => f.titulo.trim()).filter(Boolean) ?? [])]
/** Un bloque sin título se nombra por lo que muestra. */
const nombreDe = (b: Bloque) => b.titulo || b.texto.slice(0, 60) || TIPOS.find((t) => t.value === b.tipo)?.label || 'Bloque'

export type Borrador = { bloque: string; sobre: string; texto: string }

/**
 * Escribir y enviar una observación. Con un solo bloque no pregunta en cuál
 * va; desde el chat sí, porque el lugar lo propone la IA y puede errarle.
 */
export function FormularioObservacion({
  bloques,
  inicial,
  onEnviada,
  onCancelar,
}: {
  bloques: Bloque[]
  inicial?: Partial<Borrador>
  onEnviada: (o: Borrador, lista: Observacion[] | null) => void
  onCancelar: () => void
}) {
  const [o, setO] = React.useState<Borrador>(() => {
    const b = bloques.find((x) => x.clave === inicial?.bloque) ?? bloques[0]
    const sobre = inicial?.sobre?.trim() ?? ''
    return {
      bloque: b.clave,
      sobre: elementosDe(b).includes(sobre) ? sobre : '',
      texto: (inicial?.texto ?? '').slice(0, 4000),
    }
  })
  const [enviando, setEnviando] = React.useState(false)
  const elementos = elementosDe(bloques.find((b) => b.clave === o.bloque))
  const campo = 'w-full rounded-lg border border-[#b9c0c1] bg-white px-3 py-2 text-base text-[#141414] sm:text-sm'

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!o.texto.trim() || enviando) return
    setEnviando(true)
    const supabase = createClient()
    const { error } = await supabase.rpc('dejar_observacion', {
      p_bloque: o.bloque,
      p_texto: o.texto,
      p_sobre: o.sobre,
    })
    if (error) {
      setEnviando(false)
      toast.error(
        error.message === 'bloque'
          ? 'Esa parte del informe cambió. Recargá la página y volvé a enviarla.'
          : error.message === 'tope'
            ? 'Llegaste al máximo de observaciones. Avisale a Digital Amenities.'
            : 'No se pudo enviar. Tu texto sigue acá: probá de nuevo.',
      )
      return
    }
    toast.success('Observación enviada a Digital Amenities')
    const { data } = await supabase.rpc('mis_observaciones')
    onEnviada({ ...o, texto: o.texto.trim() }, (data as Observacion[] | null) ?? null)
  }

  return (
    <form onSubmit={enviar} className="flex w-full max-w-2xl flex-col gap-2 text-[#141414]">
      {bloques.length > 1 ? (
        <select
          aria-label="Parte del informe"
          className={campo}
          value={o.bloque}
          onChange={(e) => setO({ ...o, bloque: e.target.value, sobre: '' })}
        >
          {bloques.map((b) => (
            <option key={b.clave} value={b.clave}>
              {nombreDe(b)}
            </option>
          ))}
        </select>
      ) : null}
      {elementos.length ? (
        <select
          aria-label="Sobre qué"
          className={campo}
          value={o.sobre}
          onChange={(e) => setO({ ...o, sobre: e.target.value })}
        >
          <option value="">Sobre todo este bloque</option>
          {elementos.map((t) => (
            <option key={t} value={t}>
              Sobre: {t}
            </option>
          ))}
        </select>
      ) : null}
      <textarea
        autoFocus={!inicial?.texto}
        aria-label="Tu observación"
        placeholder="Qué corregirías, qué falta o qué no se entiende"
        maxLength={4000}
        rows={3}
        className={`${campo} placeholder:text-[#6b7375]`}
        value={o.texto}
        onChange={(e) => setO({ ...o, texto: e.target.value })}
      />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!o.texto.trim() || enviando}
          className="rounded-md bg-[#141414] px-3 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {enviando ? 'Enviando…' : 'Enviar observación'}
        </button>
        <button type="button" className={boton} onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

/** Las observaciones de quien lee el informe, debajo de cada bloque. */
export function ObservacionesLector({
  bloque,
  lista,
  onCambio,
  junto,
}: {
  bloque: Bloque
  lista: Observacion[]
  /** Lo que va al lado del botón. */
  junto?: React.ReactNode
  onCambio: (o: Observacion[]) => void
}) {
  const [abierto, setAbierto] = React.useState(false)
  return (
    <div className="mt-4 flex flex-col items-start gap-2 print:hidden">
      {lista.map((o) => (
        <div key={o.clave} className={`${caja} w-full max-w-2xl`}>
          {o.sobre ? <p className="font-bold">{o.sobre}</p> : null}
          <p className="break-words whitespace-pre-wrap">{o.texto}</p>
          <p className="mt-1 text-xs text-[#5a5f61]">
            Tu observación, {fecha(o.creado)}
            {o.atendida ? ' · Atendida' : ''}
          </p>
        </div>
      ))}
      {abierto ? (
        <FormularioObservacion
          bloques={[bloque]}
          onCancelar={() => setAbierto(false)}
          onEnviada={(_, nuevas) => {
            setAbierto(false)
            if (nuevas) onCambio(nuevas)
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {junto}
          <button type="button" className={`${boton} text-[#5a5f61]`} onClick={() => setAbierto(true)}>
            <MessageSquarePlus /> Dejar una observación
          </button>
        </div>
      )}
    </div>
  )
}

const MARCA = /<observacion>([\s\S]*?)<\/observacion>/g

/**
 * Las observaciones que la IA dejó preparadas en una respuesta. Nunca se
 * envían solas: la persona las revisa y toca el botón.
 */
export function separarObservaciones(
  respuesta: string,
  cambiar: (t: string) => void,
  bloques: Bloque[],
  onCambio: (o: Observacion[]) => void,
) {
  const marcas = [...respuesta.matchAll(MARCA)]
  const tarjetas = marcas.flatMap((m) => {
    let b: Partial<Borrador>
    try {
      const j = JSON.parse(m[1]) as Record<string, unknown>
      b = { bloque: String(j.bloque ?? ''), sobre: String(j.sobre ?? ''), texto: String(j.texto ?? '') }
    } catch {
      return []
    }
    // El resultado queda escrito en la charla: al volver no se ofrece de nuevo.
    const cerrar = (nota: string) => cambiar(respuesta.replace(m[0], () => nota))
    return [
      <div key={m[1]} className={`${caja} w-full`}>
        <p className="mb-2 font-bold">Observación para enviar</p>
        <FormularioObservacion
          bloques={bloques}
          inicial={b}
          onCancelar={() => cerrar('(Observación descartada.)')}
          onEnviada={(o, nuevas) => {
            const donde = bloques.find((x) => x.clave === o.bloque)
            cerrar(
              `**Observación enviada** en «${[donde && nombreDe(donde), o.sobre].filter(Boolean).join(' / ')}»: ${o.texto.replace(/[<>]/g, '')}`,
            )
            if (nuevas) onCambio(nuevas)
          }}
        />
      </div>,
    ]
  })
  return {
    // Mientras llega, la marca a medio escribir tampoco se muestra.
    texto: respuesta.replace(MARCA, '').replace(/<obs[\s\S]*$/, '').trim(),
    extra: tarjetas.length ? <div className="mt-2 flex w-full flex-col gap-3">{tarjetas}</div> : null,
  }
}

/** Las observaciones del cliente, para el equipo, en el editor del informe. */
export function ObservacionesEquipo({
  bloque,
  items,
  guardar,
}: {
  bloque: string
  items: Items
  guardar: (clave: string, cambios: Items[string]) => void
}) {
  const lista = observacionesDe(items).filter((o) => o.bloque === bloque)
  if (!lista.length) return null
  return (
    <div className="mt-4 flex flex-col gap-2">
      {lista.map((o) => (
        <div key={o.clave} className={`${caja} flex items-start gap-2 ${o.atendida ? 'opacity-60' : ''}`}>
          <div className="min-w-0 flex-1">
            {o.sobre ? <p className="font-bold">{o.sobre}</p> : null}
            <p className="break-words whitespace-pre-wrap">{o.texto}</p>
            <p className="mt-1 text-xs text-[#5a5f61]">
              {o.autor}, {fecha(o.creado)}
            </p>
          </div>
          <button
            type="button"
            aria-pressed={o.atendida}
            className={boton}
            onClick={() => guardar(o.clave, { atendida: !o.atendida })}
          >
            <Check /> {o.atendida ? 'Atendida' : 'Marcar atendida'}
          </button>
          <button
            type="button"
            aria-label="Borrar observación"
            title="Borrar observación"
            className={boton}
            onClick={() => {
              guardar(o.clave, { borrado: true })
              toast('Observación borrada', {
                action: { label: 'Deshacer', onClick: () => guardar(o.clave, { borrado: false }) },
              })
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </div>
  )
}

/** Todas las observaciones vivas, de la más vieja a la más nueva. */
export function observacionesDe(items: Items, idInforme?: string) {
  const prefijo = idInforme ? `o:${idInforme}:` : 'o:'
  return Object.entries(items)
    .filter(([clave, d]) => clave.startsWith(prefijo) && !d.borrado)
    .map(([clave, d]) => ({
      clave,
      bloque: String(d.bloque ?? ''),
      sobre: String(d.sobre ?? ''),
      texto: String(d.texto ?? ''),
      autor: String(d.autor ?? ''),
      creado: String(d.creado ?? ''),
      atendida: d.atendida === true,
    }))
    .sort((a, b) => a.creado.localeCompare(b.creado))
}
