'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, Plus } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/shared/page-header'
import { formatDate } from '@/lib/format'
import type { Relevamiento } from '@/lib/relevamiento/datos'
import { createClient } from '@/lib/supabase/client'

/**
 * Relevamientos (paso 44): la libreta de una visita a un cliente. Acá solo
 * se listan y se crean; el trabajo pasa en `/relevamiento/[id]`.
 *
 * Va por fuera del store global a propósito, igual que /web: no cuelga de
 * proyectos ni de clientes, y tiene su propia forma de guardar (ver
 * `lib/relevamiento/datos.ts`).
 */
export default function RelevamientosPage() {
  const router = useRouter()
  const supabase = React.useMemo(() => createClient(), [])
  const [lista, setLista] = React.useState<Relevamiento[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [nombre, setNombre] = React.useState('')
  const [cliente, setCliente] = React.useState('')
  const [creando, setCreando] = React.useState(false)

  React.useEffect(() => {
    supabase
      .from('relevamientos')
      .select('id, nombre, cliente, created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error: e }) => {
        if (e) setError(e.message)
        else setLista(data as Relevamiento[])
      })
  }, [supabase])

  const crear = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!nombre.trim()) return
    setCreando(true)
    const { data, error: e } = await supabase
      .from('relevamientos')
      .insert({ nombre: nombre.trim(), cliente: cliente.trim() })
      .select('id')
      .single()
    setCreando(false)
    if (e || !data) {
      toast.error(`No se pudo crear: ${e?.message ?? 'sin respuesta'}`)
      return
    }
    router.push(`/relevamiento/${data.id}`)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Relevamientos"
        description="La guía de preguntas y todo lo que se anota en una visita a un cliente."
      />

      <form
        onSubmit={crear}
        className="flex flex-col gap-2 rounded-xl border bg-card p-4 sm:flex-row sm:items-end"
      >
        <label className="flex flex-1 flex-col gap-1 text-xs text-muted-foreground">
          Nombre
          <Input
            className="text-foreground"
            placeholder="Auditoría de descuentos por planilla"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
          />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-xs text-muted-foreground">
          Cliente
          <Input
            className="text-foreground"
            placeholder="Opcional"
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
          />
        </label>
        <Button type="submit" disabled={creando || !nombre.trim()}>
          <Plus /> Nuevo relevamiento
        </Button>
      </form>

      {error ? (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          No se pudieron leer los relevamientos. Si es la primera vez, falta correr{' '}
          <code>supabase/44_relevamientos.sql</code>. Detalle: {error}
        </p>
      ) : lista === null ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : lista.length === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Todavía no hay ninguno. Creá el primero arriba.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lista.map((r) => (
            <li key={r.id}>
              <Link
                href={`/relevamiento/${r.id}`}
                className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:border-neon-green/40"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.nombre}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {[r.cliente, formatDate(r.created_at)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
