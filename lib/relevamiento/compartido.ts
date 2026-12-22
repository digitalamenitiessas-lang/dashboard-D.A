import type { SupabaseClient } from '@supabase/supabase-js'

import type { Items } from './datos'
import { bloquesDe, type Bloque } from './informes'

export type Observacion = {
  clave: string
  bloque: string
  /** El elemento del bloque del que habla; vacío si es el bloque entero. */
  sobre: string
  texto: string
  creado: string
  atendida: boolean
}

export type Conformidad = {
  bloque: string
  /** Identifica lo que decía el bloque al cargar la pantalla. */
  huella: string
  /** Cuándo la dio; null si no la dio o la retiró. */
  dada: string | null
  /** Falso si el bloque cambió después. */
  vigente: boolean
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

export async function leerConformidades(supabase: SupabaseClient): Promise<Conformidad[] | null> {
  const { data, error } = await supabase.rpc('mis_conformidades')
  if (error) console.error('[informe] conformidades:', error)
  return error ? null : (data as Conformidad[])
}

/** `null` si no se pudieron leer: no es lo mismo que no tener ninguna. */
export async function leerObservaciones(supabase: SupabaseClient): Promise<Observacion[] | null> {
  const { data, error } = await supabase.rpc('mis_observaciones')
  if (error) console.error('[informe] observaciones:', error)
  return error ? null : (data as Observacion[])
}
