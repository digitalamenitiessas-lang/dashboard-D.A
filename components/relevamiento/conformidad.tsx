'use client'

import * as React from 'react'
import { BadgeCheck, CircleCheck, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'

import type { Conformidad } from '@/lib/relevamiento/compartido'
import type { Items } from '@/lib/relevamiento/datos'
import type { Bloque } from '@/lib/relevamiento/informes'
import { createClient } from '@/lib/supabase/client'

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })

/** El botón de quien lee, al pie de cada bloque. */
export function BotonConformidad({
  c,
  onCambio,
}: {
  c: Conformidad
  onCambio: (lista: Conformidad[]) => void
}) {
  const [enviando, setEnviando] = React.useState(false)

  const dar = async (conforme: boolean) => {
    setEnviando(true)
    const supabase = createClient()
    const { error } = await supabase.rpc('dar_conformidad', {
      p_bloque: c.bloque,
      p_huella: c.huella,
      p_conforme: conforme,
    })
    if (error) {
      toast.error(
        error.message === 'cambio'
          ? 'Esta parte cambió mientras la leías. Recargá la página para ver la versión nueva.'
          : 'No se pudo guardar. Probá de nuevo.',
      )
    } else {
      // Solo se toma lo de este bloque: las huellas de los demás tienen que
      // seguir siendo las de lo que está en pantalla.
      const { data } = await supabase.rpc('mis_conformidades')
      const nueva = (data as Conformidad[] | null)?.find((x) => x.bloque === c.bloque)
      onCambio([
        {
          ...c,
          dada: conforme ? (nueva?.dada ?? new Date().toISOString()) : null,
          vigente: conforme,
        },
      ])
    }
    setEnviando(false)
  }

  if (c.vigente && c.dada) {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2 rounded-md bg-[#e2f3ea] px-3 py-1.5 text-sm text-[#0c5a36]">
        <BadgeCheck className="size-4" /> En conforme, {fecha(c.dada)}
        <button type="button" className="underline" disabled={enviando} onClick={() => void dar(false)}>
          Deshacer
        </button>
      </span>
    )
  }
  return (
    <>
      <button
        type="button"
        disabled={enviando}
        onClick={() => void dar(true)}
        className="inline-flex items-center gap-1.5 rounded-md border border-[#0f7a49] px-3 py-1.5 text-sm text-[#0c5a36] hover:bg-[#e2f3ea] disabled:opacity-50"
      >
        <CircleCheck className="size-4" /> {enviando ? 'Guardando…' : 'Dar conformidad'}
      </button>
      {c.dada ? (
        <span className="inline-flex items-center gap-1.5 text-sm text-[#8a5a00]">
          <TriangleAlert className="size-4" /> Cambió después de tu conformidad
        </span>
      ) : null}
    </>
  )
}

/** Lo primero que ve quien lee: qué tan firme es lo que sigue y cuánto le falta. */
export function AvisoLector({ total, conformes }: { total: number; conformes: number | null }) {
  return (
    <div className="mb-6 rounded-lg border border-[#d9dddd] bg-[#f4f6f6] px-4 py-3 text-sm text-[#141414] print:hidden">
      <p>
        <b>Información estimativa.</b> Muchos datos, cifras, procesos y, sobre todo, plazos son estimativos y pueden
        ser reemplazados. Si algo no es así, dejá una observación.
      </p>
      {conformes === null ? null : (
        <div className="mt-2 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#d9dddd]" aria-hidden>
            <div className="h-full bg-[#0f7a49]" style={{ width: `${total ? (conformes / total) * 100 : 0}%` }} />
          </div>
          <span className="shrink-0 tabular-nums" role="status">
            {conformes === total ? 'Todo en conforme' : `${conformes} de ${total} en conforme`}
          </span>
        </div>
      )}
    </div>
  )
}

/** JSON con las claves en orden, para comparar sin que importe cómo se guardó. */
const canon = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canon).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.entries(v)
          .filter(([, x]) => x !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([k, x]) => `${JSON.stringify(k)}:${canon(x)}`)
          .join(',')}}`
      : JSON.stringify(v ?? null)

/** Lo mismo que `contenido_validado` en la base (paso 46). */
const contenidoValidado = (d: Items[string]) => ({
  tipo: d.tipo ?? null,
  titulo: d.titulo ?? null,
  texto: d.texto ?? null,
  columnas: d.columnas ?? null,
  filas: Array.isArray(d.filas)
    ? d.filas.map((f: Record<string, unknown>) => {
        const { estado: _estado, hecho: _hecho, ...resto } = f
        return resto
      })
    : null,
})

/** Las conformidades dadas a un informe, para el equipo. */
export function conformidadesDe(items: Items, bloques: Bloque[]) {
  return Object.entries(items)
    .filter(([clave, d]) => clave.startsWith('v:') && d.conforme === true)
    .filter(([, d]) => bloques.some((b) => b.clave === d.bloque))
    .map(([clave, d]) => ({
      clave,
      bloque: String(d.bloque),
      autor: String(d.autor ?? ''),
      creado: String(d.creado ?? ''),
      vigente: canon(d.contenido) === canon(contenidoValidado(items[String(d.bloque)] ?? {})),
    }))
}

export function ConformidadesEquipo({ lista }: { lista: ReturnType<typeof conformidadesDe> }) {
  if (!lista.length) return null
  return (
    <div className="mt-4 flex flex-col gap-1 text-sm">
      {lista.map((c) =>
        c.vigente ? (
          <p key={c.clave} className="flex items-center gap-1.5 text-[#0c5a36]">
            <BadgeCheck className="size-4 shrink-0" /> En conforme: {c.autor}, {fecha(c.creado)}
          </p>
        ) : (
          <p key={c.clave} className="flex items-center gap-1.5 text-[#8a5a00]">
            <TriangleAlert className="size-4 shrink-0" /> {c.autor} dio su conformidad el {fecha(c.creado)}, pero el
            bloque cambió: tiene que darla de nuevo.
          </p>
        ),
      )}
    </div>
  )
}
