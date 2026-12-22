import { redirect } from 'next/navigation'

import { InformeCompartido } from '@/components/relevamiento/informe-compartido'
import { RUTA_CAMBIAR_PASSWORD, esLector, needsPasswordChange } from '@/lib/auth'
import type { Items } from '@/lib/relevamiento/datos'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Informe · Digital Amenities' }

/**
 * La única pantalla de una cuenta de cliente. Qué se ve lo decide la base
 * (`informe_compartido`, paso 45), no esta página.
 */
export default async function InformePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (needsPasswordChange(user)) redirect(RUTA_CAMBIAR_PASSWORD)
  if (!esLector(user)) redirect('/')

  const { data, error } = await supabase.rpc('informe_compartido')
  if (error) console.error('[informe]', error)
  const informe = data as {
    nombre: string | null
    cliente: string
    bloques: { clave: string; datos: Items[string] }[]
  } | null

  return (
    <InformeCompartido
      nombre={informe?.nombre ?? ''}
      cliente={informe?.cliente ?? ''}
      items={Object.fromEntries((informe?.bloques ?? []).map((b) => [b.clave, b.datos]))}
    />
  )
}
