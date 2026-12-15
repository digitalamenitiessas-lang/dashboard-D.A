'use client'

/**
 * La conexión con Instagram (en Contenido) y «Publicar ahora» (en cada
 * pieza). Lo de Meta vive en `lib/instagram/meta.ts`.
 */

import * as React from 'react'
import { Camera, Loader2, Send, Unplug } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import type { EstadoInstagram } from '@/app/api/instagram/estado/route'
import type { Pieza } from '@/lib/contenido/datos'

export function useEstadoInstagram() {
  const [estado, setEstado] = React.useState<EstadoInstagram | null>(null)
  const cargar = React.useCallback(async () => {
    try {
      const res = await fetch('/api/instagram/estado', { cache: 'no-store' })
      if (res.ok) setEstado((await res.json()) as EstadoInstagram)
    } catch {
      // Sin estado: no se ofrece publicar.
    }
  }, [])
  React.useEffect(() => {
    void cargar()
  }, [cargar])
  return { estado, recargar: cargar }
}

/* ------------------------------------------------------------------ */
/* La tarjeta de Contenido                                             */
/* ------------------------------------------------------------------ */

export function ConexionInstagramCard() {
  const { estado, recargar } = useEstadoInstagram()
  const [desconectando, setDesconectando] = React.useState(false)

  // La vuelta de Meta llega con ?instagram=ok|error: se avisa una vez y se
  // limpia la URL para que no se repita al recargar.
  React.useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const r = q.get('instagram')
    if (!r) return
    if (r === 'ok') toast.success(`Instagram conectado: @${q.get('usuario') ?? ''}`)
    else toast.error('No se pudo conectar Instagram', { description: q.get('motivo') ?? undefined })
    q.delete('instagram')
    q.delete('motivo')
    q.delete('usuario')
    const resto = q.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${resto ? `?${resto}` : ''}`)
  }, [])

  async function desconectar() {
    if (!window.confirm('¿Desconectar Instagram? Para volver a publicar desde acá hay que conectarlo de nuevo.')) return
    setDesconectando(true)
    const res = await fetch('/api/instagram/estado', { method: 'DELETE' })
    setDesconectando(false)
    if (res.ok) {
      toast.success('Instagram desconectado')
      void recargar()
    } else {
      toast.error('No se pudo desconectar')
    }
  }

  if (!estado) return null

  return (
    <section className="glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <Camera className="mt-0.5 size-5 shrink-0 text-neon-violet" />
        <div className="text-sm">
          <p className="font-semibold">
            {estado.conectado ? `Instagram conectado: @${estado.usuario}` : 'Publicar directo en Instagram'}
          </p>
          <p className="text-xs text-muted-foreground">
            {estado.faltaSql
              ? 'Falta correr 43_instagram_conexion.sql.'
              : !estado.lista
                ? 'Falta META_APP_SECRET en el servidor.'
                : estado.conectado
                  ? estado.venceAt
                    ? `Los carruseles y las imágenes se publican con «Publicar ahora». El permiso vence el ${new Date(estado.venceAt).toLocaleDateString('es-AR')}.`
                    : 'Los carruseles y las imágenes se publican con «Publicar ahora», desde cada pieza.'
                  : 'Conectá la cuenta una vez y los posts salen desde acá, sin bajarlos.'}
          </p>
        </div>
      </div>
      {estado.faltaSql || !estado.lista ? null : estado.conectado ? (
        <Button size="sm" variant="ghost" onClick={() => void desconectar()} disabled={desconectando}>
          <Unplug data-icon="inline-start" />
          Desconectar
        </Button>
      ) : (
        <Button size="sm" nativeButton={false} render={<a href="/api/instagram/conectar" />}>
          <Camera data-icon="inline-start" />
          Conectar Instagram
        </Button>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Publicar ahora                                                      */
/* ------------------------------------------------------------------ */

export function PublicarInstagram({
  pieza,
  guardarAntes,
  onPublicada,
}: {
  pieza: Pieza
  /** Guarda lo que está en pantalla; la ruta lee la pieza de la base. */
  guardarAntes: () => Promise<boolean>
  onPublicada: () => Promise<void> | void
}) {
  const { estado } = useEstadoInstagram()
  const [publicando, setPublicando] = React.useState(false)

  if (pieza.formato !== 'carrusel' && pieza.formato !== 'imagen') return null
  if (pieza.estado !== 'en_produccion' && pieza.estado !== 'lista') return null
  if (!estado?.conectado || !estado.lista) return null

  const placas = pieza.pantallas.filter((p) => p.texto.trim()).length

  async function publicar() {
    if (publicando) return
    if (placas === 0) {
      toast.error('Primero escribí las placas')
      return
    }
    if (!pieza.texto.trim() && !window.confirm('El post va sin texto debajo. ¿Publicar igual?')) return
    if (
      !window.confirm(
        `¿Publicar «${pieza.titulo}» en @${estado?.usuario} ahora? ${placas} ${placas === 1 ? 'imagen' : 'placas'} con el texto del post. Una vez publicado, se borra solo desde Instagram.`,
      )
    ) {
      return
    }
    if (!(await guardarAntes())) return
    setPublicando(true)
    const aviso = toast.loading('Publicando en Instagram…', { description: 'Puede tardar hasta un minuto.' })
    try {
      const res = await fetch('/api/contenido/publicar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pieza.id }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        permalink?: string | null
        aviso?: string
        error?: string
      }
      if (!res.ok) {
        toast.error('No se pudo publicar', { id: aviso, description: json.error ?? `Error ${res.status}` })
        return
      }
      toast.success('¡Publicada en Instagram!', {
        id: aviso,
        description: json.aviso ?? 'En unos días cargá los números.',
        action: json.permalink
          ? { label: 'Ver', onClick: () => window.open(json.permalink!, '_blank', 'noreferrer') }
          : undefined,
      })
      await onPublicada()
    } catch (e) {
      toast.error('No se pudo publicar', { id: aviso, description: e instanceof Error ? e.message : String(e) })
    } finally {
      setPublicando(false)
    }
  }

  return (
    <Button onClick={() => void publicar()} disabled={publicando} className="w-full">
      {publicando ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Send data-icon="inline-start" />}
      {publicando ? 'Publicando…' : 'Publicar ahora en Instagram'}
    </Button>
  )
}
