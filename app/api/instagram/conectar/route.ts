/**
 * «Conectar Instagram»: manda al diálogo de Meta (Facebook Login for
 * Business con el config_id de la app). Vuelve a /api/instagram/callback.
 */

import { randomBytes } from 'node:crypto'

import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { configMeta, urlDialogo } from '@/lib/instagram/meta'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const { base, lista } = configMeta()
  const volver = (motivo: string) =>
    NextResponse.redirect(`${base}/contenido?instagram=error&motivo=${encodeURIComponent(motivo)}`)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(`${base}/login`)
  if (!lista) return volver('Falta META_APP_SECRET en el servidor.')

  // El state vuelve en el callback: así se sabe que el pedido salió de acá.
  const state = randomBytes(18).toString('base64url')
  const res = NextResponse.redirect(urlDialogo(state))
  res.cookies.set('ig_state', state, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/api/instagram',
    maxAge: 600,
  })
  return res
}
