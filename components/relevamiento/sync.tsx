'use client'

import { Check, CloudOff, LoaderCircle, TriangleAlert } from 'lucide-react'

import type { EstadoSync } from '@/lib/relevamiento/datos'
import { cn } from '@/lib/utils'

/** En qué anda la sincronización de un relevamiento. */
export function Sync({ estado, pendientes }: { estado: EstadoSync; pendientes: number }) {
  const [Icono, textoEstado, tono] =
    estado === 'guardado'
      ? [Check, 'Guardado', 'text-neon-green']
      : estado === 'sin_conexion'
        ? [CloudOff, `Sin conexión · ${pendientes} por subir`, 'text-amber-400']
        : estado === 'error'
          ? [TriangleAlert, `Error · ${pendientes} por subir`, 'text-destructive']
          : [LoaderCircle, estado === 'cargando' ? 'Cargando' : 'Guardando', 'text-muted-foreground']
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', tono)} role="status">
      <Icono className={cn('size-3.5', Icono === LoaderCircle && 'animate-spin')} />
      {textoEstado}
    </span>
  )
}
