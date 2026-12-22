import type { SupabaseClient } from '@supabase/supabase-js'

import type { Items } from './datos'
import { bloquesDe, type Bloque } from './informes'

export type Observacion = {
  clave: string
  bloque: string
  texto: string
  creado: string
  atendida: boolean
}

/** El informe de una cuenta de cliente, tal como se lo da la base (pasos 45 y 46). */
export async function leerCompartido(
  supabase: SupabaseClient,
): Promise<{ nombre: string; cliente: string; bloques: Bloque[] } | null> {
  const { data, error } = await supabase.rpc('informe_compartido')
  if (error) console.error('[informe]', error)
  const d = data as {
    nombre: string | null
    cliente: string | null
    bloques: { clave: string; datos: Items[string] }[]
  } | null
  if (!d) return null
  const id = d.bloques[0]?.clave.split(':')[1]
  return {
    nombre: d.nombre ?? '',
    cliente: d.cliente ?? '',
    bloques: id ? bloquesDe(Object.fromEntries(d.bloques.map((b) => [b.clave, b.datos])), id) : [],
  }
}

/** `null` si no se pudieron leer: no es lo mismo que no tener ninguna. */
export async function leerObservaciones(supabase: SupabaseClient): Promise<Observacion[] | null> {
  const { data, error } = await supabase.rpc('mis_observaciones')
  if (error) console.error('[informe] observaciones:', error)
  return error ? null : (data as Observacion[])
}
