'use client'

import * as React from 'react'
import Link from 'next/link'
import {
  BarChart3,
  CalendarPlus,
  Check,
  ExternalLink,
  Lightbulb,
  Plus,
  Sparkles,
  TriangleAlert,
  Users,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader } from '@/components/shared/page-header'
import { EstadoChip, FormatoChip, TemaChip } from '@/components/contenido/chips'
import { DescartarMenu } from '@/components/contenido/descartar-menu'
import { AprobarDialog, NuevaPiezaDialog } from '@/components/contenido/pieza-dialog'
import { ConexionInstagramCard } from '@/components/contenido/instagram'
import { useStore } from '@/lib/store'
import { useMiembros, type Miembro } from '@/lib/tablero'
import { formatDateShort, todayIso } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  extrasDeSemana,
  faltanNumeros,
  lugaresDeSemana,
  lunesDe,
  resumenNumeros,
  sumarDias,
  tipoDe,
  type Formato,
  type Lugar,
  type Pieza,
  type SemanaInstagram,
} from '@/lib/contenido/datos'

type Pestana = 'semana' | 'ideas' | 'publicadas'

export default function ContenidoPage() {
  const { loading, contenidoReady, piezas } = useStore()
  const { miembros, yo } = useMiembros()
  const [pestana, setPestana] = React.useState<Pestana>('semana')
  const [nuevaAbierta, setNuevaAbierta] = React.useState(false)
  const [nuevaInicial, setNuevaInicial] = React.useState<{ fecha?: string; formato?: Formato }>({})
  const [aprobando, setAprobando] = React.useState<Pieza | null>(null)
  const [fechaSugerida, setFechaSugerida] = React.useState<string | null>(null)

  const hoy = todayIso()
  const lunesActual = lunesDe(hoy)
  const lunesProximo = sumarDias(lunesActual, 7)

  const nueva = (inicial: { fecha?: string; formato?: Formato } = {}) => {
    setNuevaInicial(inicial)
    setNuevaAbierta(true)
  }
  const aprobar = (p: Pieza, fecha?: string | null) => {
    setFechaSugerida(fecha ?? null)
    setAprobando(p)
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Contenido" description="Cargando…" />
      </div>
    )
  }

  if (!contenidoReady) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Contenido" />
        <div className="glass rounded-2xl p-6 text-sm">
          <p className="font-semibold">Falta preparar la base de datos.</p>
          <p className="mt-2 text-muted-foreground">
            Corré <code className="rounded bg-white/10 px-1">supabase/42_contenido.sql</code> en el
            SQL Editor de Supabase y recargá esta página.
          </p>
        </div>
      </div>
    )
  }

  const ideas = piezas.filter((p) => p.estado === 'idea')
  const publicadas = piezas
    .filter((p) => p.estado === 'publicada')
    .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''))
  const sinNumeros = publicadas.filter((p) => faltanNumeros(p, hoy))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Contenido"
        description="Instagram con ritmo fijo: historias martes y jueves, un post los miércoles. La IA propone y redacta; ustedes aprueban, publican a mano y cargan los números."
      >
        <Button size="sm" onClick={() => nueva()}>
          <Plus data-icon="inline-start" />
          Nueva pieza
        </Button>
      </PageHeader>

      {sinNumeros.length > 0 ? (
        <button
          type="button"
          onClick={() => setPestana('publicadas')}
          className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-left text-sm text-amber-200 transition-colors hover:bg-amber-400/15"
        >
          <BarChart3 className="mr-2 inline size-4 align-[-3px]" />
          {sinNumeros.length === 1
            ? 'Hay una publicación sin números.'
            : `Hay ${sinNumeros.length} publicaciones sin números.`}{' '}
          Cargalos desde Instagram para saber qué funciona.
        </button>
      ) : null}

      <Tabs value={pestana} onValueChange={(v) => setPestana(v as Pestana)} className="gap-4">
        <TabsList>
          <TabsTrigger value="semana">Semana</TabsTrigger>
          <TabsTrigger value="ideas">
            Ideas{ideas.length ? ` (${ideas.length})` : ''}
          </TabsTrigger>
          <TabsTrigger value="publicadas">Publicadas</TabsTrigger>
        </TabsList>

        <TabsContent value="semana" className="flex flex-col gap-4">
          <Atrasadas piezas={piezas} hoy={hoy} />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <SemanaCard
              titulo="Esta semana"
              lunes={lunesActual}
              hoy={hoy}
              miembros={miembros}
              onNueva={nueva}
              onAprobar={aprobar}
            />
            <SemanaCard
              titulo="La semana que viene"
              lunes={lunesProximo}
              hoy={hoy}
              miembros={miembros}
              onNueva={nueva}
              onAprobar={aprobar}
            />
          </div>
          <MasAdelante piezas={piezas} desde={sumarDias(lunesProximo, 7)} miembros={miembros} />
          <SeguidoresCard lunes={lunesActual} />
          <ConexionInstagramCard />
        </TabsContent>

        <TabsContent value="ideas">
          <Ideas
            piezas={piezas}
            onAprobar={aprobar}
            onNueva={() => nueva()}
          />
        </TabsContent>

        <TabsContent value="publicadas">
          <Publicadas publicadas={publicadas} hoy={hoy} />
        </TabsContent>
      </Tabs>

      <NuevaPiezaDialog
        open={nuevaAbierta}
        onOpenChange={setNuevaAbierta}
        miembros={miembros}
        yo={yo}
        inicial={nuevaInicial}
      />
      <AprobarDialog
        pieza={aprobando}
        onOpenChange={(o) => !o && setAprobando(null)}
        miembros={miembros}
        yo={yo}
        fechaSugerida={fechaSugerida}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* La semana                                                           */
/* ------------------------------------------------------------------ */

const nombreDe = (miembros: Miembro[], id: string | null) =>
  miembros.find((m) => m.userId === id)?.nombre ?? null

function SemanaCard({
  titulo,
  lunes,
  hoy,
  miembros,
  onNueva,
  onAprobar,
}: {
  titulo: string
  lunes: string
  hoy: string
  miembros: Miembro[]
  onNueva: (inicial: { fecha?: string; formato?: Formato }) => void
  onAprobar: (p: Pieza, fecha?: string | null) => void
}) {
  const { piezas } = useStore()
  const [llenando, setLlenando] = React.useState(false)
  const lugares = lugaresDeSemana(lunes, piezas)
  const extras = extrasDeSemana(lunes, piezas)
  const cubiertos = lugares.filter((l) => l.pieza).length
  const vacios = lugares.filter((l) => !l.pieza && l.propuestas.length === 0 && l.fecha >= hoy)

  return (
    <section className="glass flex flex-col gap-3 rounded-2xl p-4">
      <header className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{titulo}</h2>
          <p className="text-xs text-muted-foreground">
            {formatDateShort(lunes)} al {formatDateShort(sumarDias(lunes, 6))}
          </p>
        </div>
        <span
          className={cn(
            'rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums',
            cubiertos === lugares.length
              ? 'bg-neon-green/12 text-neon-green'
              : 'bg-white/5 text-muted-foreground',
          )}
        >
          {cubiertos} de {lugares.length}
        </span>
        {vacios.length > 0 ? (
          <Button size="sm" variant="outline" onClick={() => setLlenando(true)}>
            <Sparkles data-icon="inline-start" />
            Llenar con IA
          </Button>
        ) : null}
      </header>

      <div className="flex flex-col gap-2">
        {lugares.map((l) => (
          <LugarFila
            key={l.fecha}
            lugar={l}
            hoy={hoy}
            miembros={miembros}
            onNueva={onNueva}
            onAprobar={onAprobar}
          />
        ))}
      </div>

      {extras.length > 0 ? (
        <div className="flex flex-col gap-1.5 border-t border-white/5 pt-3">
          <p className="text-xs text-muted-foreground">Además, fuera del ritmo:</p>
          {extras.map((p) => (
            <PiezaLink key={p.id} pieza={p} miembros={miembros} conFecha />
          ))}
        </div>
      ) : null}

      <LlenarDialog
        open={llenando}
        onOpenChange={setLlenando}
        lunes={lunes}
        cuantos={vacios.length}
        titulo={titulo}
      />
    </section>
  )
}

function LugarFila({
  lugar,
  hoy,
  miembros,
  onNueva,
  onAprobar,
}: {
  lugar: Lugar
  hoy: string
  miembros: Miembro[]
  onNueva: (inicial: { fecha?: string; formato?: Formato }) => void
  onAprobar: (p: Pieza, fecha?: string | null) => void
}) {
  const { piezas } = useStore()
  const paso = lugar.fecha < hoy
  const esHoy = lugar.fecha === hoy
  const cabecera = (
    <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
      {lugar.label} {formatDateShort(lugar.fecha)} · {lugar.que}
      {esHoy ? <span className="ml-1.5 text-neon-green normal-case">hoy</span> : null}
    </p>
  )

  if (lugar.pieza) {
    return (
      <div className="flex flex-col gap-1">
        {cabecera}
        <PiezaLink pieza={lugar.pieza} miembros={miembros} atrasada={paso && lugar.pieza.estado !== 'publicada'} />
      </div>
    )
  }

  if (lugar.propuestas.length > 0) {
    return (
      <div className="flex flex-col gap-1">
        {cabecera}
        {lugar.propuestas.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-dashed border-neon-violet/30 bg-neon-violet/5 p-3"
          >
            <Link href={`/contenido/${p.id}`} className="group block">
              <p className="text-sm leading-snug font-medium text-pretty group-hover:text-neon-violet">
                {p.titulo}
              </p>
              {p.porQue ? (
                <p className="mt-1 line-clamp-3 text-xs whitespace-pre-line text-muted-foreground">
                  {p.porQue}
                </p>
              ) : null}
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <FormatoChip formato={p.formato} />
              <TemaChip tema={p.tema} />
              <div className="ml-auto flex gap-1">
                <DescartarMenu pieza={p} size="xs" />
                <Button size="xs" onClick={() => onAprobar(p, lugar.fecha)}>
                  <Check data-icon="inline-start" />
                  Aprobar
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    )
  }

  // Ideas del banco (sin fecha) del tipo que pide el lugar.
  const delBanco = piezas.filter(
    (p) => p.estado === 'idea' && !p.fecha && tipoDe(p.formato) === lugar.tipo,
  )

  return (
    <div className="flex flex-col gap-1">
      {cabecera}
      <div
        className={cn(
          'flex flex-wrap items-center gap-2 rounded-xl border border-dashed p-3',
          paso ? 'border-white/5 opacity-60' : 'border-white/10',
        )}
      >
        <p className="flex-1 text-sm text-muted-foreground">
          {paso ? 'Se pasó sin nada.' : 'Vacío.'}
        </p>
        {!paso ? (
          <>
            {delBanco.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="xs" variant="ghost" />}>
                  <Lightbulb data-icon="inline-start" />
                  Del banco
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Ideas sin fecha</DropdownMenuLabel>
                    {delBanco.slice(0, 10).map((p) => (
                      <DropdownMenuItem key={p.id} onClick={() => onAprobar(p, lugar.fecha)}>
                        <span className="line-clamp-2">{p.titulo}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                onNueva({
                  fecha: lugar.fecha,
                  formato: lugar.tipo === 'historias' ? 'historias' : 'carrusel',
                })
              }
            >
              <Plus data-icon="inline-start" />A mano
            </Button>
          </>
        ) : null}
      </div>
    </div>
  )
}

function PiezaLink({
  pieza,
  miembros,
  conFecha = false,
  atrasada = false,
}: {
  pieza: Pieza
  miembros: Miembro[]
  conFecha?: boolean
  atrasada?: boolean
}) {
  const responsable = nombreDe(miembros, pieza.responsableId)
  return (
    <Link
      href={`/contenido/${pieza.id}`}
      className={cn(
        'group block rounded-xl border p-3 transition-colors',
        atrasada
          ? 'border-amber-400/30 bg-amber-400/5 hover:bg-amber-400/10'
          : 'border-white/5 bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.05]',
      )}
    >
      <p className="text-sm leading-snug font-medium text-pretty group-hover:text-neon-green">
        {pieza.titulo}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <EstadoChip estado={pieza.estado} />
        <FormatoChip formato={pieza.formato} />
        <TemaChip tema={pieza.tema} />
        {conFecha && pieza.fecha ? (
          <span className="text-[11px] text-muted-foreground">{formatDateShort(pieza.fecha)}</span>
        ) : null}
        {responsable ? (
          <span className="ml-auto text-[11px] text-muted-foreground">{responsable}</span>
        ) : null}
      </div>
      {atrasada ? (
        <p className="mt-2 text-xs text-amber-300">
          ¿Se publicó? Marcala como publicada o cambiale el día.
        </p>
      ) : null}
    </Link>
  )
}

function Atrasadas({ piezas, hoy }: { piezas: Pieza[]; hoy: string }) {
  // Las de esta semana ya se ven en su lugar; acá sólo las de antes.
  const lunes = lunesDe(hoy)
  const atrasadas = piezas.filter(
    (p) =>
      p.fecha &&
      p.fecha < lunes &&
      (p.estado === 'en_produccion' || p.estado === 'lista'),
  )
  if (atrasadas.length === 0) return null
  return (
    <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm">
      <p className="flex items-center gap-2 font-medium text-amber-200">
        <TriangleAlert className="size-4" />
        Quedaron piezas de semanas pasadas sin publicar
      </p>
      <ul className="mt-2 flex flex-col gap-1">
        {atrasadas.map((p) => (
          <li key={p.id}>
            <Link href={`/contenido/${p.id}`} className="text-amber-100 underline-offset-2 hover:underline">
              {formatDateShort(p.fecha)} · {p.titulo}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function MasAdelante({
  piezas,
  desde,
  miembros,
}: {
  piezas: Pieza[]
  desde: string
  miembros: Miembro[]
}) {
  const futuras = piezas
    .filter((p) => p.fecha && p.fecha >= desde && p.estado !== 'descartada' && p.estado !== 'idea')
    .sort((a, b) => a.fecha!.localeCompare(b.fecha!))
  if (futuras.length === 0) return null
  return (
    <section className="glass flex flex-col gap-2 rounded-2xl p-4">
      <h2 className="text-sm font-semibold">Más adelante</h2>
      {futuras.map((p) => (
        <PiezaLink key={p.id} pieza={p} miembros={miembros} conFecha />
      ))}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Llenar con IA                                                       */
/* ------------------------------------------------------------------ */

interface IdeaIA {
  fecha: string
  formato: Formato
  tema: Pieza['tema']
  titulo: string
  idea: string
  porQue: string
  herramienta: string | null
}

function LlenarDialog({
  open,
  onOpenChange,
  lunes,
  cuantos,
  titulo,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  lunes: string
  cuantos: number
  titulo: string
}) {
  const { guardarPieza } = useStore()
  const [indicacion, setIndicacion] = React.useState('')
  const [trabajando, setTrabajando] = React.useState(false)

  React.useEffect(() => {
    if (open) setIndicacion('')
  }, [open])

  async function proponer() {
    if (trabajando) return
    setTrabajando(true)
    try {
      const res = await fetch('/api/contenido/semana', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lunes, indicacion }),
      })
      const json = (await res.json().catch(() => ({}))) as { ideas?: IdeaIA[]; error?: string }
      if (!res.ok || !json.ideas) {
        toast.error('No se pudo proponer la semana', {
          description: json.error ?? `Error ${res.status}`,
        })
        return
      }
      let creadas = 0
      for (const idea of json.ideas) {
        const ok = await guardarPieza({
          titulo: idea.titulo,
          formato: idea.formato,
          tema: idea.tema,
          herramienta: idea.herramienta,
          fecha: idea.fecha,
          porQue: idea.porQue ? `${idea.idea}\n\nPor qué: ${idea.porQue}` : idea.idea,
          estado: 'idea',
          origen: 'ia',
          pantallas: [],
        })
        if (ok) creadas++
      }
      toast.success(
        creadas === 1 ? 'Llegó una idea para aprobar' : `Llegaron ${creadas} ideas para aprobar`,
        { description: 'Aprobá las que van o descartalas con el motivo.' },
      )
      onOpenChange(false)
    } catch (e) {
      toast.error('No se pudo proponer la semana', {
        description: e instanceof Error ? e.message : String(e),
      })
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !trabajando && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Llenar {titulo.toLowerCase()}</DialogTitle>
          <DialogDescription>
            La IA propone {cuantos === 1 ? 'una idea' : `${cuantos} ideas`} para los lugares
            vacíos, mirando lo que ya se hizo, lo descartado y los números. Nada se publica: después
            se aprueba o se descarta.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={indicacion}
          onChange={(e) => setIndicacion(e.target.value)}
          placeholder="¿Algo en particular? (opcional) Ej: esta semana mostremos el link de WhatsApp"
          rows={3}
          disabled={trabajando}
        />
        <DialogFooter className="mt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={trabajando}
          >
            Cancelar
          </Button>
          <Button type="button" onClick={() => void proponer()} disabled={trabajando}>
            <Sparkles data-icon="inline-start" />
            {trabajando ? 'Pensando… (hasta medio minuto)' : 'Proponer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Seguidores de la semana                                             */
/* ------------------------------------------------------------------ */

function SeguidoresCard({ lunes }: { lunes: string }) {
  const { semanasInstagram, guardarSemanaInstagram } = useStore()
  const actual = semanasInstagram.find((s) => s.semana === lunes)
  const [seguidores, setSeguidores] = React.useState('')
  const [consultas, setConsultas] = React.useState('')
  const [guardando, setGuardando] = React.useState(false)

  React.useEffect(() => {
    setSeguidores(actual?.seguidores?.toString() ?? '')
    setConsultas(actual?.consultasTotales?.toString() ?? '')
  }, [actual?.seguidores, actual?.consultasTotales])

  const numero = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v))))

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (guardando) return
    const s = numero(seguidores)
    const c = numero(consultas)
    if ((s !== null && Number.isNaN(s)) || (c !== null && Number.isNaN(c))) {
      toast.error('Poné sólo números')
      return
    }
    setGuardando(true)
    const ok = await guardarSemanaInstagram(lunes, { seguidores: s, consultasTotales: c })
    setGuardando(false)
    if (ok) toast.success('Semana anotada')
  }

  const anteriores = semanasInstagram.filter((s) => s.semana < lunes).slice(0, 6)
  const conAnterior = (s: SemanaInstagram, i: number, lista: SemanaInstagram[]) => {
    const previa = lista[i + 1]
    if (s.seguidores === null || !previa || previa.seguidores === null) return null
    return s.seguidores - previa.seguidores
  }
  const historial = actual ? [actual, ...anteriores] : anteriores

  return (
    <section className="glass flex flex-col gap-3 rounded-2xl p-4">
      <header className="flex items-center gap-2">
        <Users className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">La cuenta esta semana</h2>
      </header>
      <form onSubmit={guardar} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Seguidores
          <Input
            inputMode="numeric"
            value={seguidores}
            onChange={(e) => setSeguidores(e.target.value)}
            className="w-32"
            placeholder="Ej: 1240"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Consultas de la semana
          <Input
            inputMode="numeric"
            value={consultas}
            onChange={(e) => setConsultas(e.target.value)}
            className="w-32"
            placeholder="Ej: 3"
          />
        </label>
        <Button size="sm" type="submit" variant="outline" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Anotar'}
        </Button>
        <p className="w-full text-xs text-muted-foreground">
          Una vez por semana. Las consultas son las personas que escribieron por Instagram,
          vengan de la pieza que vengan.
        </p>
      </form>
      {historial.length > 0 ? (
        <ul className="flex flex-wrap gap-2 text-xs">
          {historial.map((s, i) => {
            const diferencia = conAnterior(s, i, historial)
            return (
              <li key={s.semana} className="rounded-lg bg-white/[0.03] px-2.5 py-1.5">
                <span className="text-muted-foreground">Sem. {formatDateShort(s.semana)}: </span>
                <span className="font-medium tabular-nums">
                  {s.seguidores?.toLocaleString('es-AR') ?? '—'}
                </span>
                {diferencia !== null ? (
                  <span
                    className={cn(
                      'ml-1 tabular-nums',
                      diferencia > 0 ? 'text-neon-green' : diferencia < 0 ? 'text-red-300' : 'text-muted-foreground',
                    )}
                  >
                    ({diferencia > 0 ? '+' : ''}
                    {diferencia})
                  </span>
                ) : null}
                {s.consultasTotales !== null ? (
                  <span className="text-muted-foreground"> · {s.consultasTotales} consultas</span>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Ideas                                                               */
/* ------------------------------------------------------------------ */

function Ideas({
  piezas,
  onAprobar,
  onNueva,
}: {
  piezas: Pieza[]
  onAprobar: (p: Pieza, fecha?: string | null) => void
  onNueva: () => void
}) {
  const [verDescartadas, setVerDescartadas] = React.useState(false)
  const ideas = piezas
    .filter((p) => p.estado === 'idea')
    .sort((a, b) => (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999'))
  const descartadas = piezas
    .filter((p) => p.estado === 'descartada')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  return (
    <div className="flex flex-col gap-4">
      {ideas.length === 0 ? (
        <div className="glass flex flex-col items-start gap-3 rounded-2xl p-6 text-sm">
          <p className="text-muted-foreground">
            No hay ideas esperando. Usá «Llenar con IA» en la semana, o anotá una cuando se les
            ocurra algo.
          </p>
          <Button size="sm" variant="outline" onClick={onNueva}>
            <Plus data-icon="inline-start" />
            Anotar una idea
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ideas.map((p) => (
            <article key={p.id} className="glass flex flex-col gap-2 rounded-2xl p-4">
              <Link href={`/contenido/${p.id}`} className="group">
                <p className="text-sm leading-snug font-medium text-pretty group-hover:text-neon-green">
                  {p.titulo}
                </p>
              </Link>
              {p.porQue ? (
                <p className="line-clamp-4 text-xs whitespace-pre-line text-muted-foreground">
                  {p.porQue}
                </p>
              ) : null}
              <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                <FormatoChip formato={p.formato} />
                <TemaChip tema={p.tema} />
                <span className="text-[11px] text-muted-foreground">
                  {p.fecha ? `Para el ${formatDateShort(p.fecha)}` : 'Sin fecha'}
                  {p.origen === 'ia' ? ' · IA' : ''}
                </span>
              </div>
              <div className="flex justify-end gap-1">
                <DescartarMenu pieza={p} size="xs" />
                <Button size="xs" onClick={() => onAprobar(p, p.fecha)}>
                  <CalendarPlus data-icon="inline-start" />
                  Aprobar
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {descartadas.length > 0 ? (
        <div>
          <Button size="sm" variant="ghost" onClick={() => setVerDescartadas((v) => !v)}>
            {verDescartadas ? 'Ocultar' : 'Ver'} las descartadas ({descartadas.length})
          </Button>
          {verDescartadas ? <ListaDescartadas piezas={descartadas} /> : null}
        </div>
      ) : null}
    </div>
  )
}

function ListaDescartadas({ piezas }: { piezas: Pieza[] }) {
  const { guardarPieza } = useStore()
  return (
    <ul className="mt-2 flex flex-col divide-y divide-white/5 rounded-2xl border border-white/5">
      {piezas.slice(0, 30).map((p) => (
        <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{p.titulo}</span>
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              void guardarPieza({ estado: 'idea', motivoDescarte: null, fecha: null }, p.id).then(
                (ok) => ok && toast.success('Volvió al banco de ideas'),
              )
            }
          >
            Recuperar
          </Button>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Publicadas                                                          */
/* ------------------------------------------------------------------ */

function Publicadas({ publicadas, hoy }: { publicadas: Pieza[]; hoy: string }) {
  if (publicadas.length === 0) {
    return (
      <div className="glass rounded-2xl p-6 text-sm text-muted-foreground">
        Todavía no hay nada publicado. Cuando publiquen una pieza, márquenla como publicada y, a
        los pocos días, carguen sus números.
      </div>
    )
  }
  return (
    <ul className="glass flex flex-col divide-y divide-white/5 rounded-2xl">
      {publicadas.map((p) => {
        const faltan = faltanNumeros(p, hoy)
        const numeros = resumenNumeros(p)
        return (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
            <span className="w-14 shrink-0 text-xs text-muted-foreground tabular-nums">
              {formatDateShort(p.fecha)}
            </span>
            <Link
              href={`/contenido/${p.id}`}
              className="min-w-0 flex-1 text-sm font-medium text-pretty hover:text-neon-green"
            >
              {p.titulo}
            </Link>
            <FormatoChip formato={p.formato} />
            <TemaChip tema={p.tema} />
            {numeros ? (
              <span className="w-full pl-[4.25rem] text-xs text-muted-foreground sm:w-auto sm:pl-0">
                {numeros}
              </span>
            ) : faltan ? (
              <Button
                size="xs"
                variant="outline"
                className="border-amber-400/30 text-amber-200"
                nativeButton={false}
                render={<Link href={`/contenido/${p.id}#numeros`} />}
              >
                <BarChart3 data-icon="inline-start" />
                Cargar números
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">Números en unos días</span>
            )}
            {p.url ? (
              <a
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="text-muted-foreground hover:text-neon-green"
                aria-label="Abrir en Instagram"
              >
                <ExternalLink className="size-4" />
              </a>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
