'use client'

import * as React from 'react'
import { Check, MessageSquarePlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import type { Items } from '@/lib/relevamiento/datos'
import type { Observacion } from '@/lib/relevamiento/compartido'
import { createClient } from '@/lib/supabase/client'

const fecha = (iso: string) =>
  iso ? new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
const boton = 'inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm hover:bg-[#edf0f0] [&_svg]:size-4'
const caja = 'rounded-lg border border-[#e3c98a] bg-[#fff8e6] px-3 py-2 text-sm text-[#141414]'

/** Las observaciones de quien lee el informe, debajo de cada bloque. */
export function ObservacionesLector({
  bloque,
  lista,
  onCambio,
}: {
  bloque: string
  lista: Observacion[]
  onCambio: (o: Observacion[]) => void
}) {
  const [texto, setTexto] = React.useState<string | null>(null)
  const [enviando, setEnviando] = React.useState(false)

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!texto?.trim() || enviando) return
    setEnviando(true)
    const supabase = createClient()
    const { error } = await supabase.rpc('dejar_observacion', { p_bloque: bloque, p_texto: texto })
    if (error) {
      toast.error('No se pudo enviar. Tu texto sigue acá: probá de nuevo.')
    } else {
      setTexto(null)
      toast.success('Observación enviada a Digital Amenities')
      const { data } = await supabase.rpc('mis_observaciones')
      if (data) onCambio(data as Observacion[])
    }
    setEnviando(false)
  }

  return (
    <div className="mt-4 flex flex-col items-start gap-2 print:hidden">
      {lista.map((o) => (
        <div key={o.clave} className={`${caja} w-full max-w-2xl`}>
          <p className="break-words whitespace-pre-wrap">{o.texto}</p>
          <p className="mt-1 text-xs text-[#5a5f61]">
            Tu observación, {fecha(o.creado)}
            {o.atendida ? ' · Atendida' : ''}
          </p>
        </div>
      ))}
      {texto === null ? (
        <button type="button" className={`${boton} -ml-2 text-[#5a5f61]`} onClick={() => setTexto('')}>
          <MessageSquarePlus /> Dejar una observación
        </button>
      ) : (
        <form onSubmit={enviar} className="flex w-full max-w-2xl flex-col gap-2">
          <textarea
            autoFocus
            aria-label="Tu observación"
            placeholder="Qué corregirías, qué falta o qué no se entiende"
            maxLength={4000}
            rows={3}
            className="w-full rounded-lg border border-[#b9c0c1] bg-white px-3 py-2 text-base text-[#141414] placeholder:text-[#6b7375]"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!texto.trim() || enviando}
              className="rounded-md bg-[#141414] px-3 py-1.5 text-sm text-white disabled:opacity-50"
            >
              {enviando ? 'Enviando…' : 'Enviar'}
            </button>
            <button type="button" className={boton} onClick={() => setTexto(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  )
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
      texto: String(d.texto ?? ''),
      autor: String(d.autor ?? ''),
      creado: String(d.creado ?? ''),
      atendida: d.atendida === true,
    }))
    .sort((a, b) => a.creado.localeCompare(b.creado))
}
