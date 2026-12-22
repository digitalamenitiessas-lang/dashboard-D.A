'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, FilePlus2, LoaderCircle, Sparkles, Upload } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/format'
import type { Datos, Items } from '@/lib/relevamiento/datos'
import {
  claveBloqueNuevo,
  claveInforme,
  deArchivo,
  desdeLoRelevado,
  informes,
  type Contenido,
} from '@/lib/relevamiento/informes'

/** Pide a la IA uno o varios bloques. No guarda nada. */
export async function pedirBloques(pedido: {
  id: string
  tipo: 'informe' | 'bloque'
  pedido: string
  bloque: Contenido | null
}): Promise<Contenido[]> {
  const r = await fetch('/api/relevamiento/informe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pedido),
  })
  const j = (await r.json().catch(() => ({}))) as { error?: string; bloques?: Contenido[] }
  if (!r.ok || !j.bloques) throw new Error(j.error ?? `Error ${r.status}`)
  return j.bloques
}

/** La lista de informes de un relevamiento, y las dos formas de empezar uno. */
export function VistaInformes({
  relevamientoId,
  titulo,
  items,
  guardar,
  sinSubir,
}: {
  relevamientoId: string
  titulo: string
  items: Items
  guardar: (clave: string, cambios: Datos) => void
  sinSubir: number
}) {
  const router = useRouter()
  const [generando, setGenerando] = React.useState(false)
  const lista = informes(items)

  const archivo = React.useRef<HTMLInputElement>(null)

  const crear = (bloques: Contenido[], nombre = `Informe ${lista.length + 1}`) => {
    const idInforme = crypto.randomUUID()
    guardar(claveInforme(idInforme), {
      nombre,
      creado: new Date().toISOString(),
    })
    bloques.forEach((b, i) => guardar(claveBloqueNuevo(idInforme), { ...b, orden: i + 1 }))
    router.push(`/relevamiento/${relevamientoId}/informe/${idInforme}`)
  }

  const generar = async () => {
    setGenerando(true)
    try {
      crear(await pedirBloques({ id: relevamientoId, tipo: 'informe', pedido: '', bloque: null }))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo generar.')
      setGenerando(false)
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-lg font-bold">Informes</h2>
        <p className="text-sm text-muted-foreground text-pretty">
          Para mostrarle al cliente: se editan en la misma hoja, se presentan en pantalla completa y
          se guardan como PDF. Podés hacer varios del mismo relevamiento.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={generar} disabled={generando || sinSubir > 0}>
          {generando ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
          {generando ? 'Generando…' : 'Generar con IA'}
        </Button>
        <Button
          variant="outline"
          disabled={generando}
          onClick={() => crear(desdeLoRelevado(items, titulo))}
        >
          <FilePlus2 /> Armar con lo cargado
        </Button>
        <Button variant="outline" disabled={generando} onClick={() => archivo.current?.click()}>
          <Upload /> Importar
        </Button>
        <input
          ref={archivo}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Archivo de informe"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const informe = deArchivo(await f.text())
            if (informe) crear(informe.bloques, informe.nombre)
            else toast.error('Ese archivo no es una copia de un informe.')
          }}
        />
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {generando
          ? 'Puede tardar varios minutos. No cierres la pestaña.'
          : sinSubir > 0
            ? 'Hay cambios sin subir: esperá a que diga «Guardado» para usar la IA.'
            : '«Armar con lo cargado» es instantáneo y copia los registros tal como están. Los hallazgos, el plan y las fuentes quedan internos hasta que los revises.'}
      </p>

      {lista.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {lista.map((inf) => (
            <li key={inf.id}>
              <Link
                href={`/relevamiento/${relevamientoId}/informe/${inf.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5"
              >
                <span className="font-medium">{inf.nombre}</span>
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  {inf.creado ? formatDate(inf.creado) : ''}
                  <ChevronRight className="size-4" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
