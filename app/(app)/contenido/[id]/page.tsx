'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SimpleSelect } from '@/components/shared/simple-select'
import { EstadoChip, FormatoChip, TemaChip } from '@/components/contenido/chips'
import { DescartarMenu } from '@/components/contenido/descartar-menu'
import { useStore } from '@/lib/store'
import { useMiembros } from '@/lib/tablero'
import { formatDate, todayIso } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  FORMATOS,
  HERRAMIENTAS,
  MOTIVOS_DESCARTE,
  STICKERS,
  TEMAS,
  etiqueta,
  PLANTILLAS,
  metricasDe,
  pantallasIniciales,
  pantallaVacia,
  plantillaDe,
  urlHerramienta,
  type Formato,
  type MarcoPlaca,
  type Metricas,
  type Pantalla,
  type Pieza,
  type Plantilla,
  type Sticker,
  type Tema,
} from '@/lib/contenido/datos'
import { AccionesPlacas, VistaPlaca } from '@/components/contenido/placas'
import { PublicarInstagram } from '@/components/contenido/instagram'

/** Lo que se edita en la pantalla y se guarda junto. */
interface Borrador {
  titulo: string
  formato: Formato
  tema: Tema
  herramienta: string
  fecha: string
  responsableId: string
  texto: string
  pantallas: Pantalla[]
  guion: string
}

const aBorrador = (p: Pieza): Borrador => ({
  titulo: p.titulo,
  formato: p.formato,
  tema: p.tema,
  herramienta: p.herramienta ?? '',
  fecha: p.fecha ?? '',
  responsableId: p.responsableId ?? '',
  texto: p.texto,
  pantallas: p.pantallas,
  guion: p.guion,
})

const delBorrador = (b: Borrador) => ({
  titulo: b.titulo,
  formato: b.formato,
  tema: b.tema,
  herramienta: b.tema === 'amenities_gratis' && b.herramienta ? b.herramienta : null,
  fecha: b.fecha || null,
  responsableId: b.responsableId || null,
  texto: b.texto,
  pantallas: b.pantallas,
  guion: b.guion,
})

async function copiar(texto: string, que: string) {
  try {
    await navigator.clipboard.writeText(texto)
    toast.success(`${que} copiado`)
  } catch {
    toast.error('No se pudo copiar', { description: 'Seleccioná el texto y copialo a mano.' })
  }
}

export default function PiezaPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { loading, contenidoReady, piezas, guardarPieza, borrarPieza, refresh } = useStore()
  const { miembros, yo } = useMiembros()
  const pieza = piezas.find((p) => p.id === params.id)

  const [borrador, setBorrador] = React.useState<Borrador | null>(null)
  const [guardando, setGuardando] = React.useState(false)
  const [indicacion, setIndicacion] = React.useState('')
  const [redactando, setRedactando] = React.useState(false)
  const [publicando, setPublicando] = React.useState(false)

  // El borrador se arma al abrir la pieza y cuando la base devuelve una
  // versión nueva (después de guardar). `updatedAt` es la marca.
  const version = pieza ? `${pieza.id}:${pieza.updatedAt}` : null
  React.useEffect(() => {
    if (pieza) setBorrador(aBorrador(pieza))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])

  const sucio =
    !!pieza && !!borrador && JSON.stringify(borrador) !== JSON.stringify(aBorrador(pieza))

  // Avisar antes de irse con cambios sin guardar.
  React.useEffect(() => {
    if (!sucio) return
    const antes = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', antes)
    return () => window.removeEventListener('beforeunload', antes)
  }, [sucio])

  if (loading) {
    return <p className="text-sm text-muted-foreground">Cargando…</p>
  }
  if (!contenidoReady || !pieza || !borrador) {
    return (
      <div className="glass flex flex-col items-start gap-3 rounded-2xl p-6 text-sm">
        <p>{contenidoReady ? 'Esta pieza no existe o la borraron.' : 'Falta correr 42_contenido.sql.'}</p>
        <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/contenido" />}>
          Volver a Contenido
        </Button>
      </div>
    )
  }

  const cambiar = <K extends keyof Borrador>(k: K, v: Borrador[K]) =>
    setBorrador((b) => (b ? { ...b, [k]: v } : b))

  async function guardar(extra: Parameters<typeof guardarPieza>[0] = {}): Promise<boolean> {
    if (!pieza || !borrador) return false
    if (!borrador.titulo.trim()) {
      toast.error('La pieza necesita un título')
      return false
    }
    setGuardando(true)
    const ok = await guardarPieza({ ...delBorrador(borrador), ...extra }, pieza.id)
    setGuardando(false)
    return !!ok
  }

  async function redactar() {
    if (!pieza || redactando) return
    // La ruta lee la pieza de la base: lo que está en pantalla tiene que
    // estar guardado antes.
    if (sucio && !(await guardar())) return
    setRedactando(true)
    try {
      const res = await fetch('/api/contenido/redactar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pieza.id, indicacion }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        redaccion?: { texto: string; pantallas: Pantalla[]; guion: string }
        error?: string
      }
      if (!res.ok || !json.redaccion) {
        toast.error('No se pudo redactar', { description: json.error ?? `Error ${res.status}` })
        return
      }
      const r = json.redaccion
      setBorrador((b) => (b ? { ...b, texto: r.texto, pantallas: r.pantallas, guion: r.guion } : b))
      setIndicacion('')
      toast.success('Listo el borrador', { description: 'Revisalo, corregí lo que haga falta y guardá.' })
    } catch (e) {
      toast.error('No se pudo redactar', { description: e instanceof Error ? e.message : String(e) })
    } finally {
      setRedactando(false)
    }
  }

  async function pasarA(estado: Pieza['estado'], mensaje: string) {
    if (estado === 'en_produccion' && !borrador?.fecha) {
      toast.error('Para aprobarla, poné el día que sale')
      return
    }
    if (await guardar({ estado })) toast.success(mensaje)
  }

  async function borrar() {
    if (!pieza) return
    if (!window.confirm(`¿Borrar «${pieza.titulo}»? No se puede deshacer. Si no va, mejor descartala.`)) return
    if (await borrarPieza(pieza.id)) {
      toast.success('Pieza borrada')
      router.push('/contenido')
    }
  }

  const responsable = miembros.find((m) => m.userId === pieza.responsableId)?.nombre
  const herramienta = HERRAMIENTAS.find((h) => h.slug === borrador.herramienta)
  const conPantallas = borrador.formato !== 'reel'
  const conTexto = borrador.formato !== 'historias'
  const hayRedaccion =
    !!borrador.texto.trim() || !!borrador.guion.trim() || borrador.pantallas.some((p) => p.texto.trim())

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="mb-3 -ml-2 text-muted-foreground"
          nativeButton={false}
          render={<Link href="/contenido" />}
        >
          <ArrowLeft data-icon="inline-start" />
          Contenido
        </Button>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-balance">
              {pieza.titulo}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <EstadoChip estado={pieza.estado} />
              <FormatoChip formato={pieza.formato} />
              <TemaChip tema={pieza.tema} />
              <span className="text-xs text-muted-foreground">
                {pieza.fecha ? formatDate(pieza.fecha) : 'Sin fecha'}
                {responsable ? ` · ${responsable}` : ''}
                {pieza.origen === 'ia' ? ' · idea de la IA' : ''}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {sucio ? (
              <Button size="sm" onClick={() => void guardar().then((ok) => ok && toast.success('Guardado'))} disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar cambios'}
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">Todo guardado</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Redacción */}
        <div className="flex flex-col gap-4 lg:col-span-2">
          {pieza.porQue ? (
            <section className="rounded-2xl border border-neon-violet/20 bg-neon-violet/5 p-4 text-sm">
              <p className="text-xs font-medium text-neon-violet">La idea</p>
              <p className="mt-1 whitespace-pre-line text-pretty">{pieza.porQue}</p>
            </section>
          ) : null}

          <section className="glass flex flex-col gap-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="size-4 text-neon-violet" />
              <h2 className="text-sm font-semibold">
                {hayRedaccion ? 'Rehacer con IA' : 'Redactar con IA'}
              </h2>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={indicacion}
                onChange={(e) => setIndicacion(e.target.value)}
                placeholder={
                  hayRedaccion
                    ? '¿Qué cambiarías? Ej: más corto, que la encuesta sea sobre turnos'
                    : '¿Algo en particular? (opcional)'
                }
                disabled={redactando}
              />
              <Button onClick={() => void redactar()} disabled={redactando} className="shrink-0">
                <Sparkles data-icon="inline-start" />
                {redactando ? 'Escribiendo…' : hayRedaccion ? 'Rehacer' : 'Redactar'}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Escribe {borrador.formato === 'historias'
                ? 'las pantallas de las historias'
                : borrador.formato === 'reel'
                  ? 'el guion y el texto del post'
                  : 'las placas y el texto del post'}{' '}
              con la voz de la cuenta. Reemplaza lo que hay en pantalla: revisalo y guardá.
            </p>
          </section>

          {conPantallas ? (
            <EditorPantallas
              marco={{
                formato: borrador.formato,
                tema: borrador.tema,
                herramienta: delBorrador(borrador).herramienta,
              }}
              pantallas={borrador.pantallas}
              onChange={(p) => cambiar('pantallas', p)}
              textoPost={conTexto ? borrador.texto : null}
              titulo={borrador.titulo}
              sucio={sucio}
            />
          ) : null}

          {borrador.formato === 'reel' ? (
            <section className="glass flex flex-col gap-2 rounded-2xl p-4">
              <div className="flex items-center gap-2">
                <h2 className="flex-1 text-sm font-semibold">Guion</h2>
                {borrador.guion ? (
                  <Button size="xs" variant="ghost" onClick={() => void copiar(borrador.guion, 'Guion')}>
                    <Copy data-icon="inline-start" />
                    Copiar
                  </Button>
                ) : null}
              </div>
              <Textarea
                value={borrador.guion}
                onChange={(e) => cambiar('guion', e.target.value)}
                rows={12}
                placeholder="Escena por escena: qué se ve y qué se dice."
              />
            </section>
          ) : null}

          {conTexto ? (
            <section className="glass flex flex-col gap-2 rounded-2xl p-4">
              <div className="flex items-center gap-2">
                <h2 className="flex-1 text-sm font-semibold">Texto del post</h2>
                {borrador.texto ? (
                  <Button size="xs" variant="ghost" onClick={() => void copiar(borrador.texto, 'Texto')}>
                    <Copy data-icon="inline-start" />
                    Copiar
                  </Button>
                ) : null}
              </div>
              <Textarea
                value={borrador.texto}
                onChange={(e) => cambiar('texto', e.target.value)}
                rows={14}
                placeholder="El texto que va debajo del post, con los hashtags al final."
              />
              <p className="text-right text-[11px] text-muted-foreground tabular-nums">
                {borrador.texto.length} / 2200
              </p>
            </section>
          ) : null}
        </div>

        {/* Datos, estado y números */}
        <div className="flex flex-col gap-4">
          <PublicarInstagram
            pieza={pieza}
            guardarAntes={() => (sucio ? guardar() : Promise.resolve(true))}
            onPublicada={refresh}
          />

          <EstadoCard
            pieza={pieza}
            guardando={guardando}
            onPasar={pasarA}
            onPublicar={() => setPublicando(true)}
          />

          {pieza.estado === 'publicada' ? <NumerosCard pieza={pieza} /> : null}

          <section className="glass rounded-2xl p-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="p-titulo">Título o gancho</FieldLabel>
                <Input
                  id="p-titulo"
                  value={borrador.titulo}
                  onChange={(e) => cambiar('titulo', e.target.value)}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="p-formato">Formato</FieldLabel>
                  <SimpleSelect
                    id="p-formato"
                    value={borrador.formato}
                    onValueChange={(v) => {
                      const f = v as Formato
                      setBorrador((b) =>
                        b
                          ? {
                              ...b,
                              formato: f,
                              pantallas:
                                f !== 'reel' && b.pantallas.length === 0
                                  ? pantallasIniciales(f)
                                  : b.pantallas,
                            }
                          : b,
                      )
                    }}
                    options={FORMATOS.map((f) => ({ value: f.value, label: f.label }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-tema">Tema</FieldLabel>
                  <SimpleSelect
                    id="p-tema"
                    value={borrador.tema}
                    onValueChange={(v) => cambiar('tema', v as Tema)}
                    options={TEMAS.map((t) => ({ value: t.value, label: t.label }))}
                  />
                </Field>
              </div>
              {borrador.tema === 'amenities_gratis' ? (
                <Field>
                  <FieldLabel htmlFor="p-herramienta">Herramienta</FieldLabel>
                  <SimpleSelect
                    id="p-herramienta"
                    value={borrador.herramienta}
                    onValueChange={(v) => cambiar('herramienta', v)}
                    placeholder="Elegí una"
                    options={HERRAMIENTAS.map((h) => ({ value: h.slug, label: h.nombre }))}
                  />
                  {herramienta ? (
                    <FieldDescription>
                      <a
                        href={urlHerramienta(herramienta.slug)}
                        target="_blank"
                        rel="noreferrer"
                        className="underline-offset-2 hover:underline"
                      >
                        {urlHerramienta(herramienta.slug).replace('https://', '')}
                      </a>
                    </FieldDescription>
                  ) : null}
                </Field>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="p-fecha">Día que sale</FieldLabel>
                  <Input
                    id="p-fecha"
                    type="date"
                    value={borrador.fecha}
                    onChange={(e) => cambiar('fecha', e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-responsable">Quién la hace</FieldLabel>
                  <SimpleSelect
                    id="p-responsable"
                    value={borrador.responsableId}
                    onValueChange={(v) => cambiar('responsableId', v)}
                    placeholder="Sin responsable"
                    options={[
                      { value: '', label: 'Sin responsable' },
                      ...miembros.map((m) => ({
                        value: m.userId,
                        label: m.userId === yo ? `${m.nombre} (vos)` : m.nombre,
                      })),
                    ]}
                  />
                </Field>
              </div>
            </FieldGroup>
          </section>

          <Button
            variant="ghost"
            size="sm"
            className="self-start text-red-300 hover:text-red-200"
            onClick={() => void borrar()}
          >
            <Trash2 data-icon="inline-start" />
            Borrar la pieza
          </Button>
        </div>
      </div>

      <PublicarDialog
        open={publicando}
        onOpenChange={setPublicando}
        fechaInicial={borrador.fecha || todayIso()}
        guardando={guardando}
        onPublicar={async (url, fecha) => {
          const ok = await guardar({ estado: 'publicada', url: url || null, fecha })
          if (ok) {
            toast.success('¡Publicada!', {
              description: 'En unos días cargá los números desde Instagram.',
            })
            setPublicando(false)
          }
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Pantallas (historias y placas)                                      */
/* ------------------------------------------------------------------ */

function EditorPantallas({
  marco,
  pantallas,
  onChange,
  textoPost,
  titulo,
  sucio,
}: {
  marco: MarcoPlaca
  pantallas: Pantalla[]
  onChange: (p: Pantalla[]) => void
  textoPost: string | null
  titulo: string
  sucio: boolean
}) {
  const formato = marco.formato
  const historias = formato === 'historias'
  const nombre = historias ? 'Historia' : formato === 'imagen' ? 'Imagen' : 'Placa'
  const set = (i: number, cambio: Partial<Pantalla>) =>
    onChange(pantallas.map((p, j) => (j === i ? { ...p, ...cambio } : p)))
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= pantallas.length) return
    const copia = [...pantallas]
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
    onChange(copia)
  }
  const todo = pantallas
    .map((p, i) => `${nombre} ${i + 1}\n${p.texto}${p.sticker ? `\n[${etiqueta(STICKERS, p.sticker)}: ${p.detalle}]` : ''}`)
    .join('\n\n')

  return (
    <section className="glass flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold">
          {historias ? 'Las historias del día' : formato === 'imagen' ? 'La imagen' : 'Las placas'}
        </h2>
        {pantallas.some((p) => p.texto) ? (
          <Button size="xs" variant="ghost" onClick={() => void copiar(todo, 'Todo')}>
            <Copy data-icon="inline-start" />
            Copiar todo
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {historias
          ? 'De 3 a 5 pantallas, poco texto en cada una. Que la última invite a responder o a escribir. '
          : ''}
        La primera línea de cada {nombre.toLowerCase()} es el título; lo que va entre *asteriscos* sale
        en negrita.
      </p>
      <AccionesPlacas
        marco={marco}
        pantallas={pantallas}
        textoPost={textoPost}
        titulo={titulo}
        sucio={sucio}
      />
      <ol className="flex flex-col gap-3">
        {pantallas.map((p, i) => {
          const plantilla = plantillaDe(p, i, pantallas.length)
          const automatica = plantillaDe({ ...p, plantilla: null }, i, pantallas.length)
          return (
          <li
            key={i}
            className="grid grid-cols-1 gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3 sm:grid-cols-[1fr_9.5rem]"
          >
            <div className="min-w-0">
            <div className="mb-2 flex items-center gap-1">
              <span className="flex-1 text-xs font-medium text-muted-foreground">
                {nombre} {i + 1}
              </span>
              <Button size="icon-xs" variant="ghost" aria-label="Subir" onClick={() => mover(i, -1)} disabled={i === 0}>
                <ArrowUp />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Bajar"
                onClick={() => mover(i, 1)}
                disabled={i === pantallas.length - 1}
              >
                <ArrowDown />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Quitar"
                onClick={() => onChange(pantallas.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            </div>
            <SimpleSelect
              size="sm"
              className="mb-2 w-full sm:w-60"

              value={p.plantilla ?? ''}
              onValueChange={(v) => set(i, { plantilla: (v || null) as Plantilla | null })}
              options={[
                { value: '', label: `Automática (${etiqueta(PLANTILLAS, automatica)})` },
                ...PLANTILLAS.map((x) => ({ value: x.value, label: x.label })),
              ]}
            />
            <Textarea
              value={p.texto}
              onChange={(e) => set(i, { texto: e.target.value })}
              rows={plantilla === 'chat' || plantilla === 'lista' || plantilla === 'antes_despues' ? 6 : 3}
              placeholder={i === 0 ? 'El gancho' : 'Qué dice'}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              {PLANTILLAS.find((x) => x.value === plantilla)?.ayuda}
            </p>
            {historias ? (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[12rem_1fr]">
                <SimpleSelect
                  size="sm"
                  value={p.sticker ?? ''}
                  onValueChange={(v) => set(i, { sticker: (v || null) as Sticker | null })}
                  options={[
                    { value: '', label: 'Sin sticker' },
                    ...STICKERS.map((s) => ({ value: s.value, label: s.label })),
                  ]}
                />
                {p.sticker ? (
                  <Input
                    value={p.detalle}
                    onChange={(e) => set(i, { detalle: e.target.value })}
                    placeholder={
                      p.sticker === 'encuesta'
                        ? 'Pregunta / Opción 1 / Opción 2'
                        : p.sticker === 'link'
                          ? 'Adónde lleva'
                          : 'Qué dice'
                    }
                  />
                ) : null}
              </div>
            ) : null}
            </div>
            <div className="mx-auto w-40 sm:mx-0 sm:w-full">
              <VistaPlaca marco={marco} pantalla={p} indice={i} total={pantallas.length} />
            </div>
          </li>
          )
        })}
      </ol>
      {formato !== 'imagen' || pantallas.length === 0 ? (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => onChange([...pantallas, pantallaVacia()])}
        >
          <Plus data-icon="inline-start" />
          Agregar {nombre.toLowerCase()}
        </Button>
      ) : null}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Estado                                                              */
/* ------------------------------------------------------------------ */

function EstadoCard({
  pieza,
  guardando,
  onPasar,
  onPublicar,
}: {
  pieza: Pieza
  guardando: boolean
  onPasar: (estado: Pieza['estado'], mensaje: string) => Promise<void>
  onPublicar: () => void
}) {
  const pasos: Record<Pieza['estado'], string> = {
    idea: 'Es una idea. Si va, aprobala con el día que sale.',
    en_produccion: 'Se está haciendo. Cuando esté lista para subir, marcala.',
    lista: 'Lista para subir. Cuando la publiquen en Instagram, marcala como publicada.',
    publicada: 'Publicada. A los pocos días, cargá los números.',
    descartada: `Descartada${pieza.motivoDescarte ? ` (${etiqueta(MOTIVOS_DESCARTE, pieza.motivoDescarte).toLowerCase()})` : ''}.`,
  }

  return (
    <section className="glass flex flex-col gap-3 rounded-2xl p-4">
      <p className="text-sm text-pretty">{pasos[pieza.estado]}</p>
      <div className="flex flex-wrap gap-2">
        {pieza.estado === 'idea' ? (
          <Button size="sm" disabled={guardando} onClick={() => void onPasar('en_produccion', 'Aprobada: pasó a producción')}>
            <Check data-icon="inline-start" />
            Aprobar
          </Button>
        ) : null}
        {pieza.estado === 'en_produccion' ? (
          <Button size="sm" disabled={guardando} onClick={() => void onPasar('lista', 'Lista para subir')}>
            <Check data-icon="inline-start" />
            Está lista
          </Button>
        ) : null}
        {pieza.estado === 'en_produccion' || pieza.estado === 'lista' ? (
          <Button
            size="sm"
            variant={pieza.estado === 'lista' ? 'default' : 'outline'}
            disabled={guardando}
            onClick={onPublicar}
          >
            <Send data-icon="inline-start" />
            Ya se publicó
          </Button>
        ) : null}
        {pieza.estado === 'publicada' && pieza.url ? (
          <Button size="sm" variant="outline" nativeButton={false} render={<a href={pieza.url} target="_blank" rel="noreferrer" />}>
            <ExternalLink data-icon="inline-start" />
            Ver en Instagram
          </Button>
        ) : null}
        {pieza.estado === 'publicada' ? (
          <Button size="sm" variant="ghost" disabled={guardando} onClick={() => void onPasar('lista', 'Volvió a «lista»')}>
            <RotateCcw data-icon="inline-start" />
            No se publicó
          </Button>
        ) : null}
        {pieza.estado === 'descartada' ? (
          <Button size="sm" variant="outline" disabled={guardando} onClick={() => void onPasar('idea', 'Volvió al banco de ideas')}>
            <RotateCcw data-icon="inline-start" />
            Recuperar como idea
          </Button>
        ) : null}
        {pieza.estado !== 'publicada' && pieza.estado !== 'descartada' ? <DescartarMenu pieza={pieza} /> : null}
      </div>
    </section>
  )
}

function PublicarDialog({
  open,
  onOpenChange,
  fechaInicial,
  guardando,
  onPublicar,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  fechaInicial: string
  guardando: boolean
  onPublicar: (url: string, fecha: string) => Promise<void>
}) {
  const [url, setUrl] = React.useState('')
  const [fecha, setFecha] = React.useState(fechaInicial)
  React.useEffect(() => {
    if (!open) return
    setUrl('')
    // Si se publicó antes de su día, se corrige; si no, hoy.
    setFecha(fechaInicial > todayIso() ? todayIso() : fechaInicial)
  }, [open, fechaInicial])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Marcar como publicada</DialogTitle>
          <DialogDescription>
            Con el link queda a mano para volver a verla y cargar los números.
          </DialogDescription>
        </DialogHeader>
        <form
          id="publicar-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!fecha) {
              toast.error('Poné el día que salió')
              return
            }
            void onPublicar(url.trim(), fecha)
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="pub-url">Link de la publicación (opcional)</FieldLabel>
              <Input
                id="pub-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.instagram.com/p/…"
              />
              <FieldDescription>
                En las historias no hay link fijo: se puede dejar vacío.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="pub-fecha">Día que salió</FieldLabel>
              <Input id="pub-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter className="mt-4">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="publicar-form" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Publicada'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Números                                                             */
/* ------------------------------------------------------------------ */

function NumerosCard({ pieza }: { pieza: Pieza }) {
  const { guardarPieza } = useStore()
  const campos = metricasDe(pieza.formato)
  const inicial = React.useCallback(
    () => Object.fromEntries(campos.map((c) => [c.key, pieza[c.key]?.toString() ?? ''])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pieza.id, pieza.metricasAt, pieza.formato],
  )
  const [valores, setValores] = React.useState<Record<string, string>>(inicial)
  const [guardando, setGuardando] = React.useState(false)
  React.useEffect(() => setValores(inicial()), [inicial])

  // Al llegar desde «Cargar números» (#numeros), se baja hasta acá.
  const ref = React.useRef<HTMLElement>(null)
  React.useEffect(() => {
    if (window.location.hash === '#numeros') ref.current?.scrollIntoView({ block: 'start' })
  }, [])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    const cambio: Partial<Metricas> = {}
    for (const c of campos) {
      const v = (valores[c.key] ?? '').trim()
      if (v === '') {
        cambio[c.key] = null
        continue
      }
      const n = Number(v.replace(/\./g, ''))
      if (!Number.isFinite(n) || n < 0) {
        toast.error(`«${c.label}» tiene que ser un número`)
        return
      }
      cambio[c.key] = Math.round(n)
    }
    setGuardando(true)
    const ok = await guardarPieza(cambio, pieza.id)
    setGuardando(false)
    if (ok) toast.success('Números guardados')
  }

  return (
    <section
      ref={ref}
      id="numeros"
      className={cn(
        'glass flex scroll-mt-24 flex-col gap-3 rounded-2xl p-4',
        !pieza.metricasAt && 'border-amber-400/30',
      )}
    >
      <div className="flex items-center gap-2">
        <BarChart3 className="size-4 text-muted-foreground" />
        <h2 className="flex-1 text-sm font-semibold">Números</h2>
        {pieza.metricasAt ? (
          <span className="text-[11px] text-muted-foreground">Cargados el {formatDate(pieza.metricasAt.slice(0, 10))}</span>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground text-pretty">
        {pieza.formato === 'historias'
          ? 'En Instagram: tu perfil → Archivo de historias → cada historia → Actividad. Sumá las del día.'
          : 'En Instagram: la publicación → Ver estadísticas.'}{' '}
        «Consultas» es cuántas personas escribieron por esta pieza; si no se sabe exacto, una
        estimación sirve.
      </p>
      <form onSubmit={guardar} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          {campos.map((c) => (
            <label key={c.key} className="flex flex-col gap-1 text-xs text-muted-foreground">
              {c.label}
              <Input
                inputMode="numeric"
                value={valores[c.key] ?? ''}
                onChange={(e) => setValores((v) => ({ ...v, [c.key]: e.target.value }))}
                className={cn(c.key === 'consultas' && 'border-neon-green/30')}
              />
            </label>
          ))}
        </div>
        <Button type="submit" size="sm" variant="outline" disabled={guardando} className="self-start">
          {guardando ? 'Guardando…' : 'Guardar números'}
        </Button>
      </form>
    </section>
  )
}
