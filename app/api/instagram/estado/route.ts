/**
 * Cómo está la conexión con Instagram (sin el token), y desconectarla.
 */

import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { configMeta } from '@/lib/instagram/meta'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface EstadoInstagram {
  /** El servidor tiene META_APP_SECRET. */
  lista: boolean
  /** Falta correr 43_instagram_conexion.sql. */
  faltaSql: boolean
  conectado: boolean
  usuario: string | null
  venceAt: string | null
  permisos: string[]
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sin sesión' }, { status: 401 })

  const { data, error } = await supabase
    .from('instagram_conexion')
    .select('usuario, vence_at, permisos')
    .eq('id', 1)
    .maybeSingle()
  const estado: EstadoInstagram = {
    lista: configMeta().lista,
    faltaSql: error?.code === '42P01',
    conectado: !!data,
    usuario: data?.usuario ?? null,
    venceAt: data?.vence_at ?? null,
    permisos: data?.permisos ?? [],
  }
  if (error && !estado.faltaSql) console.error('[instagram/estado]', error)
  return NextResponse.json(estado)
}

export async function DELETE() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sin sesión' }, { status: 401 })
  const { error } = await supabase.from('instagram_conexion').delete().eq('id', 1)
  if (error) return NextResponse.json({ error: 'No se pudo desconectar.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
