import { redirect } from 'next/navigation'

import { InformeCompartido } from '@/components/relevamiento/informe-compartido'
import { RUTA_CAMBIAR_PASSWORD, esLector, needsPasswordChange } from '@/lib/auth'
import { leerCompartido, leerConformidades, leerObservaciones } from '@/lib/relevamiento/compartido'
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

  // Las huellas van primero: si un bloque cambia justo entre las dos lecturas,
  // la conformidad se rechaza en vez de darse sobre algo que no se vio.
  const conformidades = await leerConformidades(supabase)
  const [informe, observaciones] = await Promise.all([leerCompartido(supabase), leerObservaciones(supabase)])
  return (
    <InformeCompartido
      usuario={user.id}
      nombre={informe?.nombre ?? ''}
      cliente={informe?.cliente ?? ''}
      bloques={informe?.bloques ?? []}
      observaciones={observaciones}
      conformidades={conformidades}
    />
  )
}
