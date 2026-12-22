'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Flag,
  Pencil,
  Plus,
  Star,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/shared/page-header'
import { Asistente } from '@/components/relevamiento/asistente'
import { VistaAudios } from '@/components/relevamiento/audios'
import { VistaInformes } from '@/components/relevamiento/informes'
import { VistaPlan, planDe } from '@/components/relevamiento/plan'
import { Sync } from '@/components/relevamiento/sync'
import {
  audios,
  claveRenglonNuevo,
  clavePregunta,
  renglones,
  useRelevamiento,
  type Datos,
  type Items,
} from '@/lib/relevamiento/datos'
import {
  ESTADOS,
  REGISTROS,
  SECCIONES,
  estaCerrada,
  type Estado,
  type Pregunta,
  type Registro,
} from '@/lib/relevamiento/guia'
import { armarInforme } from '@/lib/relevamiento/informe'
import { informes } from '@/lib/relevamiento/informes'
import { OPCIONES, UNICAS } from '@/lib/relevamiento/opciones'
import { planAMarkdown } from '@/lib/relevamiento/plan'
import { cn } from '@/lib/utils'

const estadoDe = (items: Items, p: Pregunta): Estado =>
  (items[clavePregunta(p.id)]?.estado as Estado) ?? 'pendiente'

const str = (v: Datos[string]) => (typeof v === 'string' ? v : '')

export default function RelevamientoPage() {
  const { id } = useParams<{ id: string }>()
  const { relevamiento, renombrar, items, guardar, estado, error, cantPendientes, sincronizar } =
    useRelevamiento(id)
  const [vista, setVista] = React.useState<string>(SECCIONES[0].id)
  const [soloAbiertas, setSoloAbiertas] = React.useState(false)
  /** El nombre que se está escribiendo; null si no se está cambiando. */
  const [nombreNuevo, setNombreNuevo] = React.useState<string | null>(null)
  const [renombrando, setRenombrando] = React.useState(false)

  const todas = SECCIONES.flatMap((s) => s.preguntas)
  const cerradas = todas.filter((p) => estaCerrada(estadoDe(items, p))).length
  const claveAbiertas = todas.filter((p) => p.clave && !estaCerrada(estadoDe(items, p))).length

  const titulo = relevamiento?.nombre ?? 'Relevamiento'
  const listaAudios = audios(items)
  const plan = planDe(items)
  // El informe lleva también el plan, si ya se hizo: es lo que se le pasa a
  // quien arranque el proyecto.
  const informe = () =>
    armarInforme(titulo, relevamiento?.cliente ?? '', items) +
    (plan ? '\n' + planAMarkdown(plan.plan) + '\n' : '')

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(informe())
      toast.success('Informe copiado')
    } catch {
      toast.error('No se pudo copiar. Probá con Descargar.')
    }
  }

  const descargar = () => {
    const url = URL.createObjectURL(new Blob([informe()], { type: 'text/markdown' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `relevamiento-${titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  const seccion = SECCIONES.find((s) => s.id === vista)
  const registro = REGISTROS.find((r) => `reg:${r.id}` === vista)

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/relevamiento"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Relevamientos
      </Link>

      <Asistente relevamientoId={id} sinSubir={cantPendientes} />

      {nombreNuevo !== null ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            const nombre = nombreNuevo.trim()
            if (!nombre || renombrando) return
            if (nombre === relevamiento?.nombre) return setNombreNuevo(null)
            setRenombrando(true)
            try {
              await renombrar(nombre)
              setNombreNuevo(null)
              toast.success('Nombre cambiado')
            } catch {
              toast.error('No se pudo cambiar el nombre. Revisá la conexión y probá de nuevo.')
            }
            setRenombrando(false)
          }}
        >
          <Input
            autoFocus
            aria-label="Nombre del relevamiento"
            className="h-10 min-w-48 flex-1 font-display text-lg font-bold"
            maxLength={120}
            value={nombreNuevo}
            onChange={(e) => setNombreNuevo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setNombreNuevo(null)
            }}
          />
          <Button type="submit" disabled={!nombreNuevo.trim() || renombrando}>
            {renombrando ? 'Guardando…' : 'Guardar'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setNombreNuevo(null)}>
            Cancelar
          </Button>
        </form>
      ) : null}

      <PageHeader title={titulo} description={relevamiento?.cliente || undefined}>
        <Sync estado={estado} pendientes={cantPendientes} />
        {relevamiento && nombreNuevo === null ? (
          <Button variant="outline" size="sm" onClick={() => setNombreNuevo(relevamiento.nombre)}>
            <Pencil /> Cambiar nombre
          </Button>
        ) : null}
        <Button variant="outline" size="sm" onClick={copiar}>
          <Copy /> Copiar informe
        </Button>
        <Button variant="outline" size="sm" onClick={descargar}>
          <Download /> Descargar
        </Button>
      </PageHeader>

      {estado === 'error' && error ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div>
            <p className="font-medium">No se está guardando en la base.</p>
            <p className="text-muted-foreground">
              Lo que escribas queda en este navegador y se sube cuando se arregle. Detalle: {error}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <span>
          <strong className="text-foreground tabular-nums">{cerradas}</strong> de{' '}
          <span className="tabular-nums">{todas.length}</span> preguntas cerradas
        </span>
        <span className={cn(claveAbiertas > 0 && 'text-amber-400')}>
          <strong className="tabular-nums">{claveAbiertas}</strong> clave sin responder
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-4 lg:flex-col lg:self-start lg:overflow-visible lg:pb-0">
          {SECCIONES.map((s) => {
            const hechas = s.preguntas.filter((p) => estaCerrada(estadoDe(items, p))).length
            return (
              <ItemNav
                key={s.id}
                activo={vista === s.id}
                onClick={() => setVista(s.id)}
                label={s.titulo}
                cuenta={`${hechas}/${s.preguntas.length}`}
                completo={hechas === s.preguntas.length}
              />
            )
          })}
          <div className="mx-1 w-px shrink-0 bg-border lg:mx-0 lg:my-2 lg:h-px lg:w-auto" />
          {REGISTROS.map((r) => (
            <ItemNav
              key={r.id}
              activo={vista === `reg:${r.id}`}
              onClick={() => setVista(`reg:${r.id}`)}
              label={r.titulo}
              cuenta={String(renglones(items, r.id).length)}
            />
          ))}
          <div className="mx-1 w-px shrink-0 bg-border lg:mx-0 lg:my-2 lg:h-px lg:w-auto" />
          <ItemNav
            activo={vista === 'audios'}
            onClick={() => setVista('audios')}
            label="Audios"
            cuenta={String(listaAudios.length)}
          />
          <ItemNav
            activo={vista === 'plan'}
            onClick={() => setVista('plan')}
            label="Análisis y plan"
            cuenta={plan ? '✓' : ''}
            completo={!!plan}
          />
          <ItemNav
            activo={vista === 'informes'}
            onClick={() => setVista('informes')}
            label="Informes"
            cuenta={String(informes(items).length)}
          />
        </nav>

        <div className="min-w-0">
          {seccion ? (
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold">{seccion.titulo}</h2>
                  <p className="text-sm text-muted-foreground text-pretty">{seccion.objetivo}</p>
                </div>
                <Button
                  variant={soloAbiertas ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={soloAbiertas}
                  onClick={() => setSoloAbiertas((v) => !v)}
                >
                  Solo abiertas
                </Button>
              </div>
              {seccion.preguntas
                .filter((p) => !soloAbiertas || !estaCerrada(estadoDe(items, p)))
                .map((p) => (
                  <TarjetaPregunta
                    key={p.id}
                    pregunta={p}
                    datos={items[clavePregunta(p.id)] ?? {}}
                    onCambio={(c) => guardar(clavePregunta(p.id), c)}
                    onHallazgo={(detalle) => {
                      guardar(claveRenglonNuevo('hallazgos'), {
                        creado: new Date().toISOString(),
                        titulo: p.texto,
                        detalle,
                      })
                      toast.success('Anotado en Hallazgos')
                    }}
                  />
                ))}
            </section>
          ) : registro ? (
            <VistaRegistro registro={registro} items={items} guardar={guardar} />
          ) : vista === 'audios' ? (
            <VistaAudios
              relevamientoId={id}
              items={items}
              guardar={guardar}
              sincronizar={sincronizar}
            />
          ) : vista === 'plan' ? (
            <VistaPlan
              relevamientoId={id}
              items={items}
              sincronizar={sincronizar}
              sinSubir={cantPendientes}
              enTranscripcion={listaAudios.filter((a) => a.datos.estado === 'transcribiendo').length}
            />
          ) : vista === 'informes' ? (
            <VistaInformes
              relevamientoId={id}
              titulo={titulo}
              items={items}
              guardar={guardar}
              sinSubir={cantPendientes}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function ItemNav({
  activo,
  onClick,
  label,
  cuenta,
  completo,
}: {
  activo: boolean
  onClick: () => void
  label: string
  cuenta: string
  completo?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={activo ? 'page' : undefined}
      className={cn(
        'flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors',
        activo
          ? 'bg-neon-green/10 text-foreground'
          : 'text-muted-foreground hover:bg-white/5 hover:text-foreground',
      )}
    >
      {label}
      <span className={cn('text-xs tabular-nums', completo ? 'text-neon-green' : 'opacity-70')}>
        {cuenta}
      </span>
    </button>
  )
}

const TONO_ESTADO: Record<Estado, string> = {
  pendiente: 'border-border',
  respondida: 'border-neon-green/40',
  a_confirmar: 'border-amber-400/50',
  no_aplica: 'border-border opacity-60',
}

function TarjetaPregunta({
  pregunta,
  datos,
  onCambio,
  onHallazgo,
}: {
  pregunta: Pregunta
  datos: Datos
  onCambio: (cambios: Datos) => void
  onHallazgo: (detalle: string) => void
}) {
  const estado = (datos.estado as Estado) ?? 'pendiente'
  const opciones = OPCIONES[pregunta.id] ?? []
  const marcadas: string[] = Array.isArray(datos.marcadas)
    ? datos.marcadas.filter((m): m is string => typeof m === 'string')
    : []
  const unica = UNICAS.has(pregunta.id)
  const marcar = (opcion: string) => {
    const estaba = marcadas.includes(opcion)
    const siguientes = estaba
      ? marcadas.filter((m) => m !== opcion)
      : unica
        ? [opcion]
        : [...marcadas, opcion]
    // Marcar algo en una pendiente la da por respondida, igual que escribir.
    onCambio(
      estado === 'pendiente' && siguientes.length
        ? { marcadas: siguientes, estado: 'respondida' }
        : { marcadas: siguientes },
    )
  }
  return (
    <article className={cn('rounded-xl border bg-card p-4', TONO_ESTADO[estado])}>
      <div className="flex items-start gap-2">
        {pregunta.clave ? (
          <Star
            className="mt-0.5 size-4 shrink-0 fill-amber-400 text-amber-400"
            aria-label="Pregunta clave"
          />
        ) : null}
        <div className="min-w-0">
          <h3 className="font-medium text-pretty">{pregunta.texto}</h3>
          {pregunta.pista ? (
            <p className="mt-0.5 text-sm text-muted-foreground text-pretty">{pregunta.pista}</p>
          ) : null}
        </div>
      </div>

      {opciones.length ? (
        <div
          role="group"
          aria-label={unica ? 'Elegí una' : 'Marcá las que correspondan'}
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {opciones.map((o) => {
            const activa = marcadas.includes(o)
            return (
              <button
                key={o}
                type="button"
                aria-pressed={activa}
                onClick={() => marcar(o)}
                className={cn(
                  'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors md:min-h-9',
                  activa
                    ? 'border-neon-green/60 bg-neon-green/15 font-medium text-foreground'
                    : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                )}
              >
                {activa ? <Check className="size-3.5 text-neon-green" /> : null}
                {o}
              </button>
            )
          })}
        </div>
      ) : null}

      <Textarea
        className={cn('mt-3', opciones.length > 0 && 'min-h-10')}
        placeholder={opciones.length ? 'Detalle, o lo que no esté en las opciones' : 'Qué respondieron'}
        aria-label={`Respuesta: ${pregunta.texto}`}
        value={str(datos.respuesta)}
        onChange={(e) => {
          const respuesta = e.target.value
          // Escribir algo en una pendiente la da por respondida: es un toque
          // menos en el momento en que menos manos libres hay.
          onCambio(
            estado === 'pendiente' && respuesta.trim()
              ? { respuesta, estado: 'respondida' }
              : { respuesta },
          )
        }}
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Opciones
          valor={estado}
          opciones={ESTADOS.map((e) => ({ value: e.value, label: e.label }))}
          onCambio={(v) => onCambio({ estado: v })}
          etiqueta="Estado"
        />
        <Input
          className="h-9 min-w-40 flex-1 md:h-8"
          placeholder="Quién lo dijo"
          aria-label="Quién lo dijo"
          value={str(datos.fuente)}
          onChange={(e) => onCambio({ fuente: e.target.value })}
        />
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          title="Anotar esto como hallazgo"
          onClick={() => onHallazgo([...marcadas, str(datos.respuesta).trim()].filter(Boolean).join('. '))}
        >
          <Flag /> Hallazgo
        </Button>
      </div>
    </article>
  )
}

function Opciones({
  valor,
  opciones,
  onCambio,
  etiqueta,
}: {
  valor: string
  opciones: { value: string; label: string }[]
  onCambio: (v: string) => void
  etiqueta: string
}) {
  return (
    <div role="group" aria-label={etiqueta} className="flex flex-wrap gap-1">
      {opciones.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={valor === o.value}
          onClick={() => onCambio(o.value)}
          className={cn(
            'h-9 rounded-md border px-2.5 text-xs font-medium transition-colors md:h-8',
            valor === o.value
              ? 'border-neon-green/50 bg-neon-green/15 text-foreground'
              : 'border-border text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function VistaRegistro({
  registro,
  items,
  guardar,
}: {
  registro: Registro
  items: Items
  guardar: (clave: string, cambios: Datos) => void
}) {
  const filas = renglones(items, registro.id)
  const agregar = () => {
    const inicial: Datos = { creado: new Date().toISOString() }
    if (registro.id === 'pasos') inicial.orden = String(filas.length + 1)
    guardar(claveRenglonNuevo(registro.id), inicial)
  }
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold">{registro.titulo}</h2>
          <p className="text-sm text-muted-foreground text-pretty">{registro.objetivo}</p>
        </div>
        <Button size="sm" onClick={agregar}>
          <Plus /> Agregar {registro.singular}
        </Button>
      </div>

      {filas.length === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Todavía no hay nada cargado.
        </p>
      ) : null}

      {filas.map(({ clave, datos }) => (
        <article key={clave} className="rounded-xl border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {registro.campos.map((campo) => (
              <label
                key={campo.id}
                className={cn(
                  'flex flex-col gap-1 text-xs text-muted-foreground',
                  (campo.tipo === 'largo' || campo.titulo) && 'sm:col-span-2',
                )}
              >
                {campo.label}
                {campo.tipo === 'largo' ? (
                  <Textarea
                    className="min-h-12 text-foreground"
                    value={str(datos[campo.id])}
                    onChange={(e) => guardar(clave, { [campo.id]: e.target.value })}
                  />
                ) : campo.tipo === 'opcion' ? (
                  <Opciones
                    etiqueta={campo.label}
                    valor={str(datos[campo.id])}
                    opciones={(campo.opciones ?? []).map((o) => ({ value: o, label: o }))}
                    onCambio={(v) =>
                      guardar(clave, { [campo.id]: v === str(datos[campo.id]) ? '' : v })
                    }
                  />
                ) : (
                  <Input
                    className="text-foreground"
                    value={str(datos[campo.id])}
                    onChange={(e) => guardar(clave, { [campo.id]: e.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => {
                if (window.confirm(`¿Borrar este ${registro.singular}?`)) {
                  guardar(clave, { borrado: true })
                }
              }}
            >
              <Trash2 /> Borrar
            </Button>
          </div>
        </article>
      ))}
    </section>
  )
}
