'use client'

import * as React from 'react'

import { Papel, VistaBloque, estilos } from '@/components/relevamiento/papel'
import type { Bloque, Fila } from '@/lib/relevamiento/informes'
import { cn } from '@/lib/utils'

/** El informe como lo ve el cliente. Va colgado de `body`: así se imprime solo. */
export function Presentacion({
  nombre,
  bloques,
  dialogo,
  acciones,
  onMarcar,
  debajo,
  arriba,
}: {
  nombre: string
  bloques: Bloque[]
  /** Si tapa una pantalla del sistema, en vez de ser la pantalla. */
  dialogo?: boolean
  /** Botones al final de la barra. */
  acciones: React.ReactNode
  /** Sin esto, los estados y las casillas quedan fijos. */
  onMarcar?: (clave: string, filas: Fila[]) => void
  /** Lo que va al pie de cada bloque. */
  debajo?: (b: Bloque) => React.ReactNode
  /** Lo que va antes del primer bloque. */
  arriba?: React.ReactNode
}) {
  const [conFuentes, setConFuentes] = React.useState(true)
  return (
    <div
      id="informe-presentacion"
      {...(dialogo ? { role: 'dialog', 'aria-modal': true } : { role: 'main' })}
      aria-label={nombre}
      className="fixed inset-0 z-50 overflow-y-auto bg-white"
    >
      <div className="sticky top-0 z-10 flex items-center gap-1 bg-[#141414] px-3 py-2 text-sm text-white print:hidden">
        <nav aria-label="Secciones" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {bloques
            .filter((b) => b.seccion)
            .map((b) => (
              <button
                key={b.clave}
                type="button"
                className="shrink-0 rounded-md px-3 py-1.5 hover:bg-white/15"
                onClick={() => document.getElementById(b.clave)?.scrollIntoView({ behavior: 'smooth' })}
              >
                {b.seccion}
              </button>
            ))}
        </nav>
        <button
          type="button"
          aria-pressed={conFuentes}
          className="shrink-0 rounded-md px-3 py-1.5 hover:bg-white/15"
          onClick={() => setConFuentes(!conFuentes)}
        >
          {conFuentes ? 'Ocultar fuentes' : 'Ver fuentes'}
        </button>
        {acciones}
      </div>
      <Papel className={conFuentes ? undefined : estilos.sinFuentes}>
        {arriba}
        {bloques.map((b, i) => (
          <section key={b.clave} id={b.clave} className={cn(estilos.bloque, 'scroll-mt-12')}>
            <VistaBloque
              bloque={b}
              portada={i === 0}
              onMarcar={onMarcar && ((filas) => onMarcar(b.clave, filas))}
            />
            {debajo?.(b)}
          </section>
        ))}
      </Papel>
    </div>
  )
}
