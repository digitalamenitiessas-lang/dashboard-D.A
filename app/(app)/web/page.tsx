'use client'

import * as React from 'react'
import { Eye, MessageSquareText, Send, Users } from 'lucide-react'

import { PageHeader } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { StatCard } from '@/components/shared/stat-card'
import { formatDateShort } from '@/lib/format'
import { createClient } from '@/lib/supabase/client'

/**
 * Visitas de digitalamenities.com.ar (paso 29). Sin cookies ni datos
 * personales: «visitas» son pestañas distintas, «vistas» son páginas vistas.
 * Los números salen de `resumen_web(dias)`, que ya los agrupa en la base.
 */

interface Resumen {
  dias: number
  desde: string
  totales: {
    vistas: number
    visitas: number
    contacto_abierto: number
    contacto_enviado: number
    vistas_previo: number
    visitas_previo: number
  }
  por_dia: { dia: string; vistas: number; visitas: number }[]
  paginas: { ruta: string; vistas: number; visitas: number }[]
  referentes: { referente: string; visitas: number }[]
  dispositivos: { dispositivo: string; visitas: number }[]
  eventos: { nombre: string; cantidad: number }[]
}

const RANGOS = [
  { value: '7', label: 'Últimos 7 días' },
  { value: '30', label: 'Últimos 30 días' },
  { value: '90', label: 'Últimos 90 días' },
]

const NOMBRES_PAGINA: Record<string, string> = {
  '/': 'Inicio',
  '/herramientas': 'Herramientas',
  '/herramientas/anotador-de-truco': 'Anotador de truco',
  '/herramientas/dividir-gastos': 'Dividir gastos',
  '/herramientas/link-de-whatsapp': 'Link de WhatsApp y QR',
}

const NOMBRES_EVENTO: Record<string, string> = {
  contacto_abierto: 'Abrió «Contanos tu proyecto»',
  contacto_enviado: 'Envió el formulario de contacto',
  truco_partida_empezada: 'Truco: partida empezada',
  truco_partida_terminada: 'Truco: partida terminada',
  gastos_compartido: 'Gastos: mandó el resumen por WhatsApp',
  gastos_copiado: 'Gastos: copió el resumen',
  wa_link_copiado: 'WhatsApp: copió el link',
  wa_link_probado: 'WhatsApp: probó el link',
  wa_qr_descargado: 'WhatsApp: descargó el QR',
}

const NOMBRES_DISPOSITIVO: Record<string, string> = {
  celular: 'Celular',
  tablet: 'Tablet',
  compu: 'Computadora',
  otro: 'Otro',
}

const nombreOrigen = (r: string) => (r === 'directo' ? 'Directo o sin dato' : r)

const numero = (n: number) => new Intl.NumberFormat('es-AR').format(n)

/** «+25% vs. período anterior», o nada si antes no había datos. */
function comparacion(actual: number, previo: number, dias: number) {
  if (!previo) return actual ? `Sin datos de los ${dias} días anteriores` : undefined
  const cambio = Math.round(((actual - previo) / previo) * 100)
  return `${cambio > 0 ? '+' : ''}${cambio}% vs. los ${dias} días anteriores`
}

const esFaltante = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|does not exist/i.test(e.message ?? ''))

export default function WebPage() {
  const supabase = React.useMemo(() => createClient(), [])
  const [rango, setRango] = React.useState('30')
  const [datos, setDatos] = React.useState<Resumen | null>(null)
  const [estado, setEstado] = React.useState<'cargando' | 'listo' | 'falta' | 'error'>('cargando')

  React.useEffect(() => {
    let vigente = true
    setEstado('cargando')
    supabase.rpc('resumen_web', { p_dias: Number(rango) }).then(({ data, error }) => {
      if (!vigente) return
      if (error) {
        console.error('[web] resumen_web:', error)
        setEstado(esFaltante(error) ? 'falta' : 'error')
        return
      }
      setDatos(data as Resumen)
      setEstado('listo')
    })
    return () => {
      vigente = false
    }
  }, [supabase, rango])

  if (estado === 'falta') {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Visitas de la web" />
        <div className="glass rounded-2xl p-6 text-sm">
          <p className="font-semibold">Falta preparar la base de datos.</p>
          <p className="mt-2 text-muted-foreground">
            Corré <code className="rounded bg-white/10 px-1">supabase/29_visitas_web.sql</code> en
            el SQL Editor de Supabase y recargá esta página.
          </p>
        </div>
      </div>
    )
  }

  const t = datos?.totales
  const conversion = t && t.visitas ? Math.round((t.contacto_abierto / t.visitas) * 1000) / 10 : 0

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Visitas de la web"
        description="digitalamenities.com.ar, sin cookies ni datos personales. Una visita es una pestaña abierta; una vista, cada página que se mira."
      >
        <SimpleSelect size="sm" value={rango} onValueChange={setRango} options={RANGOS} className="w-44" />
      </PageHeader>

      {estado === 'error' ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-red-200">
          No se pudieron traer las visitas. Probá recargar la página.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Visitas"
          value={t ? numero(t.visitas) : '—'}
          hint={t && datos ? comparacion(t.visitas, t.visitas_previo, datos.dias) : undefined}
          icon={Users}
          accent="blue"
        />
        <StatCard
          label="Páginas vistas"
          value={t ? numero(t.vistas) : '—'}
          hint={t && datos ? comparacion(t.vistas, t.vistas_previo, datos.dias) : undefined}
          icon={Eye}
        />
        <StatCard
          label="Abrieron el contacto"
          value={t ? numero(t.contacto_abierto) : '—'}
          hint={t && t.visitas ? `${String(conversion).replace('.', ',')}% de las visitas` : undefined}
          icon={MessageSquareText}
          accent="violet"
        />
        <StatCard
          label="Enviaron el formulario"
          value={t ? numero(t.contacto_enviado) : '—'}
          icon={Send}
          accent="green"
        />
      </div>

      <section className="glass rounded-2xl p-4 sm:p-5" aria-labelledby="web-por-dia">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="web-por-dia" className="font-semibold">
            Visitas por día
          </h2>
          {datos ? (
            <p className="text-xs text-muted-foreground">
              Desde el {formatDateShort(datos.desde)}
            </p>
          ) : null}
        </div>
        <BarrasPorDia datos={datos?.por_dia ?? []} cargando={estado === 'cargando'} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Lista
          titulo="Páginas más visitadas"
          vacio="Todavía no hay visitas en este período."
          filas={(datos?.paginas ?? []).map((p) => ({
            clave: p.ruta,
            nombre: NOMBRES_PAGINA[p.ruta] ?? p.ruta,
            detalle: NOMBRES_PAGINA[p.ruta] ? p.ruta : undefined,
            valor: p.visitas,
            extra: `${numero(p.vistas)} vistas`,
          }))}
        />
        <Lista
          titulo="De dónde llegan"
          vacio="Todavía no hay visitas en este período."
          filas={(datos?.referentes ?? []).map((r) => ({
            clave: r.referente,
            nombre: nombreOrigen(r.referente),
            valor: r.visitas,
          }))}
        />
        <Lista
          titulo="Desde qué dispositivo"
          vacio="Todavía no hay visitas en este período."
          filas={(datos?.dispositivos ?? []).map((d) => ({
            clave: d.dispositivo,
            nombre: NOMBRES_DISPOSITIVO[d.dispositivo] ?? d.dispositivo,
            valor: d.visitas,
          }))}
        />
        <Lista
          titulo="Qué hicieron"
          vacio="Todavía no hay acciones en este período."
          unidad="veces"
          filas={(datos?.eventos ?? []).map((e) => ({
            clave: e.nombre,
            nombre: NOMBRES_EVENTO[e.nombre] ?? e.nombre,
            valor: e.cantidad,
          }))}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        Las visitas del equipo no deberían contar: abrí la web una vez en cada celular y compu con{' '}
        <code className="rounded bg-white/10 px-1">?no-contar</code> al final de la dirección
        (digitalamenities.com.ar/?no-contar). Con <code className="rounded bg-white/10 px-1">?contar</code>{' '}
        vuelve a contar.
      </p>
    </div>
  )
}

/** Una barra por día, ancladas abajo. Una sola serie: sin leyenda, el título la nombra. */
function BarrasPorDia({ datos, cargando }: { datos: Resumen['por_dia']; cargando: boolean }) {
  const max = Math.max(1, ...datos.map((d) => d.visitas))
  const total = datos.reduce((t, d) => t + d.visitas, 0)
  const pocas = datos.length <= 31

  if (!cargando && total === 0) {
    return <p className="mt-6 py-10 text-center text-sm text-muted-foreground">Todavía no hay visitas en este período.</p>
  }

  return (
    <div className="mt-4">
      <div className="relative flex h-44 items-end gap-[2px] border-b border-white/10" role="img" aria-label={`Visitas por día: ${total} en total`}>
        <span className="pointer-events-none absolute top-0 left-0 text-[11px] text-muted-foreground tabular-nums">
          {max}
        </span>
        {datos.map((d) => {
          const alto = (d.visitas / max) * 100
          return (
            <div key={d.dia} className="group relative flex h-full min-w-0 flex-1 items-end">
              <div
                className="w-full rounded-t-[4px] bg-neon-blue/80 transition-colors group-hover:bg-neon-blue"
                style={{ height: d.visitas ? `max(2px, ${alto}%)` : 0 }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-white/10 bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-lg group-hover:block">
                <span className="font-medium">{formatDateShort(d.dia)}</span> · {d.visitas}{' '}
                {d.visitas === 1 ? 'visita' : 'visitas'} · {d.vistas} vistas
              </div>
            </div>
          )
        })}
      </div>
      {datos.length ? (
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
          <span>{formatDateShort(datos[0].dia)}</span>
          {pocas && datos.length > 2 ? <span>{formatDateShort(datos[Math.floor(datos.length / 2)].dia)}</span> : null}
          <span>{formatDateShort(datos[datos.length - 1].dia)}</span>
        </div>
      ) : null}
    </div>
  )
}

function Lista({
  titulo,
  filas,
  vacio,
  unidad = 'visitas',
}: {
  titulo: string
  filas: { clave: string; nombre: string; detalle?: string; valor: number; extra?: string }[]
  vacio: string
  unidad?: string
}) {
  const max = Math.max(1, ...filas.map((f) => f.valor))
  return (
    <section className="glass rounded-2xl p-4 sm:p-5">
      <h2 className="font-semibold">{titulo}</h2>
      {filas.length ? (
        <ul className="mt-3 flex flex-col gap-2.5">
          {filas.map((f) => (
            <li key={f.clave} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate" title={f.detalle ?? f.nombre}>
                  {f.nombre}
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  <span className="font-medium text-foreground">{numero(f.valor)}</span> {unidad}
                  {f.extra ? ` · ${f.extra}` : ''}
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-white/5">
                <div className="h-full rounded-full bg-neon-blue/70" style={{ width: `${(f.valor / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">{vacio}</p>
      )}
    </section>
  )
}
