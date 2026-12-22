'use client'

import * as React from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  EyeOff,
  LoaderCircle,
  Plus,
  Presentation,
  Printer,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Asistente } from '@/components/relevamiento/asistente'
import { pedirBloques } from '@/components/relevamiento/informes'
import { Papel, VistaBloque, estilos } from '@/components/relevamiento/papel'
import { Sync } from '@/components/relevamiento/sync'
import { useRelevamiento } from '@/lib/relevamiento/datos'
import {
  BLOQUE_VACIO,
  FILA_VACIA,
  TIPOS,
  aArchivo,
  bloquesDe,
  claveBloqueNuevo,
  claveInforme,
  type Bloque,
  type Contenido,
  type TipoBloque,
} from '@/lib/relevamiento/informes'
import { cn } from '@/lib/utils'

const contenidoDe = ({ clave: _clave, orden: _orden, ...c }: Bloque): Contenido => c

export default function InformePage() {
  const { id, informe } = useParams<{ id: string; informe: string }>()
  const router = useRouter()
  const { relevamiento, items, guardar, estado, error, cantPendientes } = useRelevamiento(id)
  const [presentando, setPresentando] = React.useState(false)
  const [imprimir, setImprimir] = React.useState(false)
  const [conFuentes, setConFuentes] = React.useState(true)
  /** Dónde está abierto el pedido a la IA: la clave de un bloque, o 'nuevo'. */
  const [ia, setIa] = React.useState<string | null>(null)

  const meta = items[claveInforme(informe)]
  const nombre = typeof meta?.nombre === 'string' ? meta.nombre : ''
  const bloques = bloquesDe(items, informe)
  const visibles = bloques.filter((b) => !b.interno)

  const agregar = (b: Contenido) =>
    guardar(claveBloqueNuevo(informe), { ...b, orden: (bloques.at(-1)?.orden ?? 0) + 1 })

  const mover = (i: number, paso: -1 | 1) => {
    const j = i + paso
    if (j < 0 || j >= bloques.length) return
    // Se renumera todo: dos bloques podrían haber quedado con el mismo orden
    // si dos personas agregaron a la vez.
    const orden = [...bloques]
    ;[orden[i], orden[j]] = [orden[j], orden[i]]
    orden.forEach((b, k) => {
      if (b.orden !== k + 1) guardar(b.clave, { orden: k + 1 })
    })
  }

  React.useEffect(() => {
    if (!presentando) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresentando(false)
    }
    document.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', tecla)
      document.body.style.overflow = ''
    }
  }, [presentando])

  // Se imprime la vista de presentación, así que primero tiene que estar en
  // pantalla. El nombre del PDF sale del título de la página.
  React.useEffect(() => {
    if (!presentando || !imprimir) return
    const antes = document.title
    document.title = [relevamiento?.cliente || relevamiento?.nombre, nombre].filter(Boolean).join(' - ')
    window.print()
    document.title = antes
    setImprimir(false)
  }, [presentando, imprimir, nombre, relevamiento])

  if (!meta || meta.borrado) {
    return (
      <p className="text-sm text-muted-foreground">
        {estado === 'cargando' || estado === 'guardando' ? 'Cargando…' : 'Este informe no existe o se borró.'}{' '}
        <Link href={`/relevamiento/${id}`} className="underline">
          Volver al relevamiento
        </Link>
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/relevamiento/${id}`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {relevamiento?.nombre ?? 'Relevamiento'}
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="h-10 min-w-48 flex-1 font-display text-lg font-bold"
          aria-label="Nombre del informe"
          value={nombre}
          onChange={(e) => guardar(claveInforme(informe), { nombre: e.target.value })}
        />
        <Sync estado={estado} pendientes={cantPendientes} />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Borrar informe"
          title="Borrar informe"
          onClick={() => {
            if (!window.confirm('¿Borrar este informe?')) return
            guardar(claveInforme(informe), { borrado: true })
            router.push(`/relevamiento/${id}`)
          }}
        >
          <Trash2 />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Descargar una copia"
          title="Descargar una copia, para importarla en otro relevamiento"
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([aArchivo(nombre, bloques)], { type: 'application/json' }),
            )
            const a = document.createElement('a')
            a.href = url
            a.download = `${nombre || 'informe'}.json`
            a.click()
            URL.revokeObjectURL(url)
          }}
        >
          <Download />
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setPresentando(true)
            setImprimir(true)
          }}
        >
          <Printer /> PDF
        </Button>
        <Button onClick={() => setPresentando(true)}>
          <Presentation /> Presentar
        </Button>
      </div>
      {estado === 'error' && error ? (
        <p className="text-sm text-destructive">
          No se está guardando en la base. Lo que escribas queda en este navegador. Detalle: {error}
        </p>
      ) : null}

      <Asistente relevamientoId={id} sinSubir={cantPendientes} />

      <Papel className="rounded-xl">
        {bloques.map((b, i) => (
          <section key={b.clave} className={cn(estilos.bloque, b.interno && estilos.interno)}>
            <div className="mb-3 flex flex-wrap items-center gap-1 text-sm text-[#5a5f61]">
              <select
                aria-label="Tipo de bloque"
                className="h-8 rounded-md border border-[#d9dddd] bg-white px-2"
                value={b.tipo}
                onChange={(e) => guardar(b.clave, { tipo: e.target.value })}
              >
                {TIPOS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <input
                aria-label="Sección que empieza acá"
                title="Si este bloque abre una sección, su nombre. Arma el índice de la presentación."
                placeholder="Sección"
                className="h-8 w-32 rounded-md border border-[#d9dddd] bg-white px-2 placeholder:text-[#858d8f]"
                value={b.seccion}
                onChange={(e) => guardar(b.clave, { seccion: e.target.value })}
              />
              <BotonHoja onClick={() => setIa(ia === b.clave ? null : b.clave)} activo={ia === b.clave}>
                <Sparkles /> Refinar con IA
              </BotonHoja>
              <BotonHoja
                onClick={() => guardar(b.clave, { interno: !b.interno })}
                activo={b.interno}
                titulo="Solo para el equipo: no sale al presentar ni en el PDF"
              >
                <EyeOff /> Interno
              </BotonHoja>
              <span className="flex-1" />
              <BotonHoja titulo="Subir" onClick={() => mover(i, -1)} apagado={i === 0}>
                <ArrowUp />
              </BotonHoja>
              <BotonHoja titulo="Bajar" onClick={() => mover(i, 1)} apagado={i === bloques.length - 1}>
                <ArrowDown />
              </BotonHoja>
              <BotonHoja
                titulo="Borrar bloque"
                onClick={() => {
                  guardar(b.clave, { borrado: true })
                  toast('Bloque borrado', {
                    action: { label: 'Deshacer', onClick: () => guardar(b.clave, { borrado: false }) },
                  })
                }}
              >
                <Trash2 />
              </BotonHoja>
            </div>
            {ia === b.clave ? (
              <PedidoIA
                relevamientoId={id}
                bloque={contenidoDe(b)}
                sinSubir={cantPendientes}
                onUsar={(c) => {
                  // Un bloque interno no se vuelve visible por una respuesta de
                  // la IA: eso lo decide una persona.
                  guardar(b.clave, { ...c, interno: b.interno || c.interno })
                  setIa(null)
                }}
                onCerrar={() => setIa(null)}
              />
            ) : null}
            <VistaBloque
              bloque={b}
              portada={b.clave === visibles[0]?.clave}
              onCambio={(c) => guardar(b.clave, c)}
              onMarcar={(filas) => guardar(b.clave, { filas })}
            />
          </section>
        ))}

        <div className="mt-6 border-t border-[#d9dddd] pt-5">
          <p className="mb-2 font-bold">Agregar</p>
          <div className="flex flex-wrap gap-2">
            <BotonHoja onClick={() => setIa(ia === 'nuevo' ? null : 'nuevo')} activo={ia === 'nuevo'} borde>
              <Sparkles /> Con IA
            </BotonHoja>
            {TIPOS.map((t) => (
              <BotonHoja
                key={t.value}
                borde
                onClick={() => agregar(bloqueVacio(t.value))}
              >
                <Plus /> {t.label}
              </BotonHoja>
            ))}
          </div>
          {ia === 'nuevo' ? (
            <div className="mt-3">
              <PedidoIA
                relevamientoId={id}
                bloque={null}
                sinSubir={cantPendientes}
                onUsar={(c) => {
                  agregar(c)
                  setIa(null)
                }}
                onCerrar={() => setIa(null)}
              />
            </div>
          ) : null}
        </div>
      </Papel>

      {presentando
        ? createPortal(
            <div
              id="informe-presentacion"
              role="dialog"
              aria-modal="true"
              aria-label={nombre}
              className="fixed inset-0 z-50 overflow-y-auto bg-white"
            >
              <div className="sticky top-0 z-10 flex items-center gap-1 bg-[#141414] px-3 py-2 text-sm text-white print:hidden">
                <nav aria-label="Secciones" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
                  {visibles
                    .filter((b) => b.seccion)
                    .map((b) => (
                      <button
                        key={b.clave}
                        type="button"
                        className="shrink-0 rounded-md px-3 py-1.5 hover:bg-white/15"
                        onClick={() =>
                          document.getElementById(b.clave)?.scrollIntoView({ behavior: 'smooth' })
                        }
                      >
                        {b.seccion}
                      </button>
                    ))}
                </nav>
                <button
                  type="button"
                  aria-pressed={conFuentes}
                  className="shrink-0 rounded-md px-3 py-1.5 hover:bg-white/15"
                  onClick={() => setConFuentes(!conFuentes)}
                >
                  {conFuentes ? 'Ocultar fuentes' : 'Ver fuentes'}
                </button>
                <button
                  type="button"
                  autoFocus
                  aria-label="Salir de la presentación"
                  title="Salir (Esc)"
                  onClick={() => setPresentando(false)}
                  className="shrink-0 rounded-md p-1.5 hover:bg-white/15"
                >
                  <X className="size-5" />
                </button>
              </div>
              <Papel className={conFuentes ? undefined : estilos.sinFuentes}>
                {visibles.map((b, i) => (
                  <section key={b.clave} id={b.clave} className={cn(estilos.bloque, 'scroll-mt-12')}>
                    <VistaBloque
                      bloque={b}
                      portada={i === 0}
                      onMarcar={(filas) => guardar(b.clave, { filas })}
                    />
                  </section>
                ))}
              </Papel>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

const bloqueVacio = (tipo: TipoBloque): Contenido => ({
  ...BLOQUE_VACIO,
  tipo,
  filas: tipo === 'texto' ? [] : [{ ...FILA_VACIA }, { ...FILA_VACIA }],
})

function BotonHoja({
  children,
  onClick,
  activo,
  apagado,
  titulo,
  borde,
}: {
  children: React.ReactNode
  onClick: () => void
  activo?: boolean
  apagado?: boolean
  titulo?: string
  borde?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={apagado}
      title={titulo}
      aria-label={titulo}
      aria-pressed={activo}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm text-[#5a5f61] hover:bg-[#eaf4f5] hover:text-[#141414] disabled:opacity-30 [&_svg]:size-4',
        borde && 'border border-[#d9dddd] bg-white',
        activo && 'bg-[#dff1f3] text-[#141414]',
      )}
    >
      {children}
    </button>
  )
}

/** Se pide un cambio, se mira la propuesta y recién ahí se usa. */
function PedidoIA({
  relevamientoId,
  bloque,
  sinSubir,
  onUsar,
  onCerrar,
}: {
  relevamientoId: string
  bloque: Contenido | null
  sinSubir: number
  onUsar: (c: Contenido) => void
  onCerrar: () => void
}) {
  const [pedido, setPedido] = React.useState('')
  const [pensando, setPensando] = React.useState(false)
  const [propuesta, setPropuesta] = React.useState<Contenido | null>(null)

  const pedir = async () => {
    setPensando(true)
    try {
      const [b] = await pedirBloques({
        id: relevamientoId,
        tipo: 'bloque',
        pedido,
        // Si ya hay una propuesta, el pedido siguiente la sigue afinando.
        bloque: propuesta ?? bloque,
      })
      setPropuesta(b)
      setPedido('')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo pedir.')
    } finally {
      setPensando(false)
    }
  }

  return (
    <div className="mb-5 rounded-xl border border-[#9fd3da] bg-[#f1f9fa] p-4">
      {propuesta ? (
        <div className="mb-4 rounded-lg bg-white p-4">
          <p className="mb-2 text-sm text-[#5a5f61]">
            Propuesta de la IA. Revisá los datos antes de usarla.
            {propuesta.interno ? ' La marcó como interna.' : ''}
          </p>
          <VistaBloque bloque={propuesta} />
        </div>
      ) : null}
      <Textarea
        autoFocus
        className="border-[#d9dddd] bg-white text-[#141414] dark:bg-white"
        aria-label="Qué querés que haga la IA"
        placeholder={
          propuesta
            ? 'Pedir otro cambio sobre esta propuesta'
            : bloque
              ? 'Por ejemplo: más corto, dejá solo los tres más graves, explicalo para alguien que no es técnico'
              : 'Por ejemplo: un bloque con lo que pidieron sobre servidores y ambiente de prueba'
        }
        value={pedido}
        onChange={(e) => setPedido(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && pedido.trim() && !pensando) void pedir()
        }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {propuesta ? (
          <Button size="sm" onClick={() => onUsar(propuesta)} disabled={pensando}>
            Usar propuesta
          </Button>
        ) : null}
        <BotonHoja borde onClick={() => void pedir()} apagado={pensando || !pedido.trim()}>
          {pensando ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
          {pensando ? 'Pensando…' : 'Pedir'}
        </BotonHoja>
        <BotonHoja onClick={onCerrar}>{propuesta ? 'Descartar' : 'Cerrar'}</BotonHoja>
        {sinSubir > 0 && !pensando ? (
          <span className="text-sm text-[#8a5a00]">
            Lo último que cargaste en el relevamiento todavía se está subiendo.
          </span>
        ) : null}
      </div>
    </div>
  )
}
