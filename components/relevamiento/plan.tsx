'use client'

import * as React from 'react'
import { Copy, LoaderCircle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/format'
import type { Items } from '@/lib/relevamiento/datos'
import { esquemaPlan, planAMarkdown, type Plan } from '@/lib/relevamiento/plan'
import { cn } from '@/lib/utils'

/** El plan guardado, si hay uno y tiene la forma que se espera. */
export function planDe(items: Items): { plan: Plan; generado: string; autor: string } | null {
  const d = items.plan
  const p = esquemaPlan.safeParse(d?.plan)
  if (!d || !p.success) return null
  return {
    plan: p.data,
    generado: typeof d.generado === 'string' ? d.generado : '',
    autor: typeof d.autor === 'string' ? d.autor : '',
  }
}

const TONO: Record<string, string> = {
  alta: 'text-destructive',
  imprescindible: 'text-destructive',
  media: 'text-amber-400',
  importante: 'text-amber-400',
  baja: 'text-muted-foreground',
  deseable: 'text-muted-foreground',
}

export function VistaPlan({
  relevamientoId,
  items,
  sincronizar,
  sinSubir,
  enTranscripcion,
}: {
  relevamientoId: string
  items: Items
  sincronizar: () => Promise<void>
  /** Cambios que todavía no llegaron a la base: el análisis no los vería. */
  sinSubir: number
  enTranscripcion: number
}) {
  const [analizando, setAnalizando] = React.useState(false)
  const guardado = planDe(items)

  const analizar = async () => {
    setAnalizando(true)
    try {
      const r = await fetch('/api/relevamiento/analizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: relevamientoId }),
      })
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string }
        throw new Error(j.error ?? `Error ${r.status}`)
      }
      await sincronizar()
      toast.success('Análisis listo')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo analizar.')
    } finally {
      setAnalizando(false)
    }
  }

  const copiar = async () => {
    if (!guardado) return
    try {
      await navigator.clipboard.writeText(planAMarkdown(guardado.plan))
      toast.success('Plan copiado')
    } catch {
      toast.error('No se pudo copiar.')
    }
  }

  const aviso =
    sinSubir > 0
      ? `Hay ${sinSubir} cambios sin subir: esperá a que diga «Guardado» para que entren.`
      : enTranscripcion > 0
        ? `Hay ${enTranscripcion} audio(s) transcribiéndose: si analizás ahora, no entran.`
        : null

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold">Análisis y plan</h2>
          <p className="text-sm text-muted-foreground text-pretty">
            La IA lee las respuestas, los registros y los audios, y arma problemas, requisitos,
            módulos y etapas. Es un borrador para revisar: puede equivocarse.
          </p>
        </div>
        <div className="flex gap-2">
          {guardado ? (
            <Button size="sm" variant="outline" onClick={copiar}>
              <Copy /> Copiar plan
            </Button>
          ) : null}
          <Button size="sm" onClick={analizar} disabled={analizando}>
            {analizando ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
            {analizando ? 'Analizando…' : guardado ? 'Volver a analizar' : 'Analizar y planificar'}
          </Button>
        </div>
      </div>

      {aviso ? <p className="text-sm text-amber-400">{aviso}</p> : null}
      {analizando ? (
        <p className="text-sm text-muted-foreground" role="status">
          Puede tardar un par de minutos. No cierres la pestaña.
        </p>
      ) : null}

      {!guardado ? (
        <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Todavía no se hizo ningún análisis.
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {[guardado.generado ? `Generado el ${formatDate(guardado.generado)}` : '', guardado.autor]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className="text-pretty">{guardado.plan.resumen}</p>

          <Bloque titulo="Problemas" vacio={!guardado.plan.problemas.length}>
            {guardado.plan.problemas.map((x, i) => (
              <Renglon key={i} titulo={x.titulo} marca={x.severidad}>
                {x.detalle}
                {x.evidencia ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Evidencia: {x.evidencia}
                  </span>
                ) : null}
              </Renglon>
            ))}
          </Bloque>

          <Bloque titulo="Requisitos" vacio={!guardado.plan.requisitos.length}>
            {guardado.plan.requisitos.map((x, i) => (
              <Renglon key={i} titulo={x.titulo} marca={x.prioridad}>
                {x.detalle}
              </Renglon>
            ))}
          </Bloque>

          <Bloque titulo="Módulos" vacio={!guardado.plan.modulos.length}>
            {guardado.plan.modulos.map((x, i) => (
              <Renglon key={i} titulo={x.nombre}>
                {x.que_hace}
                {x.datos ? (
                  <span className="mt-1 block text-xs text-muted-foreground">Datos: {x.datos}</span>
                ) : null}
              </Renglon>
            ))}
          </Bloque>

          <Bloque titulo="Etapas" vacio={!guardado.plan.etapas.length}>
            {guardado.plan.etapas.map((x, i) => (
              <Renglon key={i} titulo={`${i + 1}. ${x.nombre}`} marca={x.duracion}>
                {x.objetivo}
                {x.entregables.length ? (
                  <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                    {x.entregables.map((e, j) => (
                      <li key={j}>{e}</li>
                    ))}
                  </ul>
                ) : null}
              </Renglon>
            ))}
          </Bloque>

          <Bloque titulo="Riesgos" vacio={!guardado.plan.riesgos.length}>
            {guardado.plan.riesgos.map((x, i) => (
              <Renglon key={i} titulo={x.riesgo}>
                {x.mitigacion}
              </Renglon>
            ))}
          </Bloque>

          <Lista titulo="Falta relevar" renglones={guardado.plan.faltantes} />
          <Lista titulo="Próximos pasos" renglones={guardado.plan.proximos_pasos} />
        </>
      )}
    </section>
  )
}

function Bloque({
  titulo,
  vacio,
  children,
}: {
  titulo: string
  vacio: boolean
  children: React.ReactNode
}) {
  if (vacio) return null
  return (
    <div>
      <h3 className="mb-2 font-display font-bold">{titulo}</h3>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  )
}

function Renglon({
  titulo,
  marca,
  children,
}: {
  titulo: string
  marca?: string
  children: React.ReactNode
}) {
  return (
    <article className="rounded-xl border bg-card px-4 py-3 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-medium text-pretty">{titulo}</h4>
        {marca ? (
          <span className={cn('shrink-0 text-xs', TONO[marca] ?? 'text-muted-foreground')}>
            {marca}
          </span>
        ) : null}
      </div>
      <div className="mt-1 text-pretty">{children}</div>
    </article>
  )
}

function Lista({ titulo, renglones }: { titulo: string; renglones: string[] }) {
  if (!renglones.length) return null
  return (
    <div>
      <h3 className="mb-2 font-display font-bold">{titulo}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {renglones.map((r, i) => (
          <li key={i} className="text-pretty">
            {r}
          </li>
        ))}
      </ul>
    </div>
  )
}
