'use client'

import * as React from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * Los datos de un relevamiento, pensados para usarse en la oficina del
 * cliente con la conexión que haya.
 *
 * Todo cambio va PRIMERO a la memoria y a `localStorage`, y después a la
 * base. Si no hay red no se pierde nada: la clave queda marcada como
 * pendiente y se reintenta sola (al volver la conexión, al volver a la
 * pestaña y cada 20 segundos). La misma vuelta trae lo que cargaron los
 * demás.
 *
 * Lo que NO resuelve: abrir la pantalla por primera vez sin conexión. La
 * página la sirve el servidor, así que hay que entrar con red al menos una
 * vez y no cerrar la pestaña.
 *
 * Cada dato es una fila de `relevamiento_items` (ver
 * `supabase/44_relevamientos.sql`). Si dos personas editan la misma clave,
 * gana la última que guardó; claves distintas no se pisan nunca.
 */

/** Casi todo es texto; `marcadas` es una lista y el item `plan` trae un objeto. */
export type Datos = Record<string, unknown>
export type Items = Record<string, Datos>

export interface Relevamiento {
  id: string
  nombre: string
  cliente: string
  created_at: string
}

export type EstadoSync = 'cargando' | 'guardado' | 'guardando' | 'sin_conexion' | 'error'

const CADA_MS = 20_000
const ESPERA_MS = 700
const llaveLocal = (id: string) => `relevamiento:${id}`

interface Guardado {
  items: Items
  pendientes: string[]
}

function leerLocal(id: string): Guardado {
  try {
    const crudo = localStorage.getItem(llaveLocal(id))
    if (crudo) {
      const g = JSON.parse(crudo) as Partial<Guardado>
      return { items: g.items ?? {}, pendientes: g.pendientes ?? [] }
    }
  } catch {
    // localStorage lleno, bloqueado o con basura: se sigue sin copia local.
  }
  return { items: {}, pendientes: [] }
}

export function useRelevamiento(id: string) {
  const supabase = React.useMemo(() => createClient(), [])
  const [relevamiento, setRelevamiento] = React.useState<Relevamiento | null>(null)
  const [items, setItems] = React.useState<Items>({})
  const [estado, setEstado] = React.useState<EstadoSync>('cargando')
  const [error, setError] = React.useState<string | null>(null)
  const [cantPendientes, setCantPendientes] = React.useState(0)

  // La verdad vive en estos refs; el estado de React es su espejo para
  // pintar. Así `sincronizar` no depende de closures viejas.
  const itemsRef = React.useRef<Items>({})
  const pendientes = React.useRef<Set<string>>(new Set())
  const enCurso = React.useRef(false)
  const temporizador = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const persistir = React.useCallback(() => {
    setCantPendientes(pendientes.current.size)
    try {
      localStorage.setItem(
        llaveLocal(id),
        JSON.stringify({ items: itemsRef.current, pendientes: [...pendientes.current] }),
      )
    } catch {
      // Sin copia local se sigue igual; la base es la que manda.
    }
  }, [id])

  const sincronizar = React.useCallback(async () => {
    if (enCurso.current) return
    enCurso.current = true
    let ok = false
    try {
      // 1. Subir lo pendiente.
      const claves = [...pendientes.current]
      if (claves.length) {
        setEstado('guardando')
        const enviado = new Map(claves.map((c) => [c, itemsRef.current[c]]))
        const { error: e } = await supabase.from('relevamiento_items').upsert(
          claves.map((clave) => ({
            relevamiento_id: id,
            clave,
            datos: itemsRef.current[clave] ?? {},
          })),
          { onConflict: 'relevamiento_id,clave' },
        )
        if (e) throw e
        // Solo deja de estar pendiente lo que no cambió mientras viajaba.
        for (const [clave, datos] of enviado) {
          if (itemsRef.current[clave] === datos) pendientes.current.delete(clave)
        }
      }

      // 2. Traer lo de los demás, sin pisar lo que sigue pendiente acá.
      const { data, error: e2 } = await supabase
        .from('relevamiento_items')
        .select('clave, datos')
        .eq('relevamiento_id', id)
      if (e2) throw e2
      const siguiente: Items = { ...itemsRef.current }
      let cambio = false
      for (const fila of data ?? []) {
        if (pendientes.current.has(fila.clave)) continue
        const remoto = fila.datos as Datos
        if (JSON.stringify(siguiente[fila.clave]) !== JSON.stringify(remoto)) {
          siguiente[fila.clave] = remoto
          cambio = true
        }
      }
      if (cambio) {
        itemsRef.current = siguiente
        setItems(siguiente)
      }
      persistir()
      setError(null)
      setEstado(pendientes.current.size ? 'guardando' : 'guardado')
      ok = true
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)
      // Sin red, fetch falla con TypeError; lo demás es un error de verdad
      // (tabla que falta, sesión vencida) y hay que mostrarlo.
      const sinRed = !navigator.onLine || /fetch|network/i.test(mensaje)
      setError(sinRed ? null : mensaje)
      setEstado(sinRed ? 'sin_conexion' : 'error')
    } finally {
      enCurso.current = false
      // Si se escribió algo mientras viajaba el envío, va otra vuelta. Solo
      // si esta salió bien: tras un error se espera al intervalo, para no
      // martillar una base que no responde.
      if (ok && pendientes.current.size && !temporizador.current) {
        temporizador.current = setTimeout(() => {
          temporizador.current = null
          void sincronizar()
        }, ESPERA_MS)
      }
    }
  }, [id, supabase, persistir])

  // Arranque: copia local al instante, después la base.
  React.useEffect(() => {
    const local = leerLocal(id)
    itemsRef.current = local.items
    pendientes.current = new Set(local.pendientes)
    setItems(local.items)
    setCantPendientes(local.pendientes.length)

    let vivo = true
    supabase
      .from('relevamientos')
      .select('id, nombre, cliente, created_at')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => {
        if (vivo && data) setRelevamiento(data as Relevamiento)
      })
    void sincronizar()

    const intervalo = setInterval(() => void sincronizar(), CADA_MS)
    const alVolver = () => {
      if (document.visibilityState === 'visible') void sincronizar()
    }
    const alConectar = () => void sincronizar()
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('online', alConectar)
    return () => {
      vivo = false
      clearInterval(intervalo)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('online', alConectar)
    }
  }, [id, supabase, sincronizar])

  /** Mezcla `cambios` en el dato de `clave` y lo deja pendiente de subir. */
  const guardar = React.useCallback(
    (clave: string, cambios: Datos) => {
      const siguiente = {
        ...itemsRef.current,
        [clave]: { ...itemsRef.current[clave], ...cambios },
      }
      itemsRef.current = siguiente
      pendientes.current.add(clave)
      setItems(siguiente)
      persistir()
      if (temporizador.current) clearTimeout(temporizador.current)
      temporizador.current = setTimeout(() => {
        temporizador.current = null
        void sincronizar()
      }, ESPERA_MS)
    },
    [persistir, sincronizar],
  )

  /** Cambia el nombre en la base. Necesita conexión: no pasa por los pendientes. */
  const renombrar = React.useCallback(
    async (nombre: string) => {
      const { data, error: e } = await supabase
        .from('relevamientos')
        .update({ nombre })
        .eq('id', id)
        .select('id, nombre, cliente, created_at')
        .single()
      if (e) throw e
      setRelevamiento(data as Relevamiento)
    },
    [id, supabase],
  )

  return { relevamiento, renombrar, items, guardar, estado, error, cantPendientes, sincronizar }
}

/* ------------------------------------------------------------------ */
/* Claves                                                              */
/* ------------------------------------------------------------------ */

export const clavePregunta = (idPregunta: string) => `p:${idPregunta}`
export const claveRenglonNuevo = (idRegistro: string) =>
  `r:${idRegistro}:${crypto.randomUUID()}`

/** Los audios vivos, del más viejo al más nuevo. */
export function audios(items: Items) {
  return Object.entries(items)
    .filter(([clave, datos]) => clave.startsWith('a:') && !datos.borrado)
    .map(([clave, datos]) => ({ clave, datos }))
    .sort((a, b) => String(a.datos.creado ?? '').localeCompare(String(b.datos.creado ?? '')))
}

/** Los renglones vivos de un registro, en el orden en que se cargaron. */
export function renglones(items: Items, idRegistro: string) {
  const prefijo = `r:${idRegistro}:`
  return Object.entries(items)
    .filter(([clave, datos]) => clave.startsWith(prefijo) && !datos.borrado)
    .map(([clave, datos]) => ({ clave, datos }))
    .sort((a, b) => String(a.datos.creado ?? '').localeCompare(String(b.datos.creado ?? '')))
}
