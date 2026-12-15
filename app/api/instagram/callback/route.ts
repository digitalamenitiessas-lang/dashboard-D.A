/**
 * La vuelta del diálogo de Meta: cambia el `code` por el token, busca la
 * cuenta de Instagram y guarda la conexión (con el token cifrado).
 * Termina siempre en /contenido, con ?instagram=ok o =error&motivo=….
 */

import { NextResponse, type NextRequest } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { ErrorMeta, cifrar, conectar, configMeta } from '@/lib/instagram/meta'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const { base } = configMeta()
  const ir = (q: string) => {
    const res = NextResponse.redirect(`${base}/contenido?${q}`)
    res.cookies.delete({ name: 'ig_state', path: '/api/instagram' })
    return res
  }
  const fallo = (motivo: string) => ir(`instagram=error&motivo=${encodeURIComponent(motivo)}`)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(`${base}/login`)

  const q = req.nextUrl.searchParams
  if (q.get('error')) {
    return fallo(
      q.get('error_reason') === 'user_denied'
        ? 'Se canceló la conexión en Meta.'
        : q.get('error_description') || 'Meta no dio el permiso.',
    )
  }
  const state = q.get('state')
  if (!state || state !== req.cookies.get('ig_state')?.value) {
    return fallo('El pedido venció o no salió de acá. Tocá «Conectar Instagram» de nuevo.')
  }
  const code = q.get('code')
  if (!code) return fallo('Meta no devolvió el código.')

  try {
    const c = await conectar(code)
    const { error } = await supabase.from('instagram_conexion').upsert({
      id: 1,
      ig_user_id: c.igUserId,
      usuario: c.usuario,
      token_cifrado: cifrar(c.token),
      vence_at: c.venceAt,
      permisos: c.permisos,
      conectado_por: user.id,
      conectado_at: new Date().toISOString(),
    })
    if (error) {
      console.error('[instagram/callback] base:', error)
      return fallo(
        error.code === '42P01'
          ? 'Falta correr 43_instagram_conexion.sql.'
          : 'No se pudo guardar la conexión.',
      )
    }
    console.info(`[instagram/callback] conectada @${c.usuario} (${c.permisos.join(', ')})`)
    return ir(`instagram=ok&usuario=${encodeURIComponent(c.usuario)}`)
  } catch (e) {
    console.error('[instagram/callback]', e)
    return fallo(e instanceof ErrorMeta ? e.message : 'No se pudo conectar con Meta.')
  }
}
