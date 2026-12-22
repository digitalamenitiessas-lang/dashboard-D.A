'use client'

import * as React from 'react'

import { numero, NIVELES, FILA_VACIA, type Contenido, type Fila } from '@/lib/relevamiento/informes'
import { cn } from '@/lib/utils'
import e from './papel.module.css'

/** Qué se escribe en cada lugar de la fila, según el bloque. */
const PISTAS: Record<Contenido['tipo'], [string, string, string]> = {
  texto: ['', '', ''],
  cifras: ['Cifra', 'Qué mide', ''],
  barras: ['Categoría', 'Número', 'Unidad'],
  circuito: ['Paso', 'Quién o con qué', 'Qué puede fallar'],
  tarjetas: ['Hallazgo', 'Qué pasa', 'Cómo se resolvería'],
  tabla: ['Necesidad', 'Qué proponemos', 'Qué cambia'],
  etapas: ['Etapa', 'Entregables, uno por renglón', 'Plazo'],
  lista: ['Qué hace falta', 'Quién y para cuándo', ''],
}

function Campo({
  valor,
  pista,
  onCambio,
}: {
  valor: string
  pista: string
  /** Sin esto, el campo es solo lectura. */
  onCambio?: (v: string) => void
}) {
  if (!onCambio) return <span className={e.fijo}>{valor}</span>
  return (
    <textarea
      className={e.campo}
      rows={1}
      value={valor}
      placeholder={pista}
      aria-label={pista}
      onChange={(ev) => onCambio(ev.target.value)}
    />
  )
}

export function VistaBloque({
  bloque,
  portada = false,
  onCambio,
  onMarcar,
}: {
  bloque: Contenido
  /** El primer bloque del informe abre con letra grande. */
  portada?: boolean
  onCambio?: (cambios: Partial<Contenido>) => void
  /** Tildar una lista: se puede también presentando. */
  onMarcar?: (filas: Fila[]) => void
}) {
  const { tipo, filas } = bloque
  const editar = !!onCambio
  const conCambio = (i: number, c: Partial<Fila>) =>
    filas.map((f, j) => (j === i ? { ...f, ...c } : f))
  const campo = (i: number, k: 'titulo' | 'detalle' | 'extra') => (
    <Campo
      valor={filas[i][k]}
      pista={PISTAS[tipo][k === 'titulo' ? 0 : k === 'detalle' ? 1 : 2]}
      onCambio={onCambio && ((v) => onCambio({ filas: conCambio(i, { [k]: v }) }))}
    />
  )
  const mayor = Math.max(...filas.map((f) => numero(f.detalle)), 0) || 1

  const cuerpo = (f: Fila, i: number) => {
    const nombre = <div className={e.nombre}>{campo(i, 'titulo')}</div>
    const detalle = editar || f.detalle ? <div className={e.detalle}>{campo(i, 'detalle')}</div> : null
    const extra = editar || f.extra ? <div className={e.extra}>{campo(i, 'extra')}</div> : null

    if (tipo === 'barras') {
      return (
        <>
          {nombre}
          <div className={e.pista}>
            <div className={e.barra} style={{ width: `${(numero(f.detalle) / mayor) * 56}%` }} />
            <div className={e.valor}>
              {campo(i, 'detalle')}
              {editar || f.extra ? campo(i, 'extra') : null}
            </div>
          </div>
        </>
      )
    }
    if (tipo === 'tarjetas') {
      return (
        <>
          {editar ? (
            <select
              className={cn(e.nivel, f.nivel === 'alta' && e.alta, f.nivel === 'media' && e.media)}
              aria-label="Severidad"
              value={f.nivel}
              onChange={(ev) =>
                onCambio?.({ filas: conCambio(i, { nivel: ev.target.value as Fila['nivel'] }) })
              }
            >
              {NIVELES.map((n) => (
                <option key={n} value={n}>
                  {n === 'ninguno' ? 'Sin severidad' : n[0].toUpperCase() + n.slice(1)}
                </option>
              ))}
            </select>
          ) : f.nivel !== 'ninguno' ? (
            <span className={cn(e.nivel, f.nivel === 'alta' && e.alta, f.nivel === 'media' && e.media)}>
              {f.nivel[0].toUpperCase() + f.nivel.slice(1)}
            </span>
          ) : null}
          {nombre}
          {detalle}
          {extra}
        </>
      )
    }
    if (tipo === 'etapas') {
      const puntos = f.detalle.split('\n').filter((p) => p.trim())
      return (
        <>
          {extra}
          {nombre}
          {editar ? (
            detalle
          ) : puntos.length ? (
            <ul className={e.puntos}>
              {puntos.map((p, j) => (
                <li key={j}>{p}</li>
              ))}
            </ul>
          ) : null}
        </>
      )
    }
    if (tipo === 'lista') {
      return (
        <>
          <input
            type="checkbox"
            aria-label={f.titulo || 'Hecho'}
            checked={!!f.hecho}
            disabled={!onMarcar}
            onChange={(ev) => onMarcar?.(conCambio(i, { hecho: ev.target.checked }))}
          />
          <div>
            {nombre}
            {detalle}
          </div>
        </>
      )
    }
    if (tipo === 'cifras') {
      return (
        <>
          {nombre}
          {detalle}
        </>
      )
    }
    if (tipo === 'tabla') {
      // Las tres columnas siempre, aunque falte un dato: si no, se corren.
      return (
        <>
          {nombre}
          <div className={e.detalle}>{campo(i, 'detalle')}</div>
          <div className={e.extra}>{campo(i, 'extra')}</div>
        </>
      )
    }
    return (
      <>
        {nombre}
        {detalle}
        {extra}
      </>
    )
  }

  return (
    <div className={cn(portada && e.portada)}>
      {editar || bloque.titulo ? (
        <div className={e.titulo} role="heading" aria-level={portada ? 1 : 2}>
          <Campo
            valor={bloque.titulo}
            pista="Título"
            onCambio={onCambio && ((titulo) => onCambio({ titulo }))}
          />
        </div>
      ) : null}
      {editar || bloque.texto ? (
        <div className={e.texto}>
          <Campo
            valor={bloque.texto}
            pista={tipo === 'texto' ? 'Escribí acá' : 'Bajada (opcional)'}
            onCambio={onCambio && ((texto) => onCambio({ texto }))}
          />
        </div>
      ) : null}
      {tipo !== 'texto' && filas.length ? (
        <div className={cn(e.filas, e[tipo])}>
          {filas.map((f, i) => (
            <div key={i} className={e.fila}>
              {cuerpo(f, i)}
              {onCambio ? (
                <button
                  type="button"
                  className={e.quitar}
                  aria-label={`Quitar ${f.titulo || 'fila'}`}
                  onClick={() => onCambio({ filas: filas.filter((_, j) => j !== i) })}
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {onCambio && tipo !== 'texto' ? (
        <button
          type="button"
          className="mt-4 rounded-md border border-[#d5dfd8] bg-white px-3 py-1.5 text-sm hover:border-[#087a4b]"
          onClick={() => onCambio({ filas: [...filas, { ...FILA_VACIA }] })}
        >
          Agregar {PISTAS[tipo][0].toLowerCase()}
        </button>
      ) : null}
    </div>
  )
}

export function Papel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn(e.papel, className)}>
      <div className={e.interior}>{children}</div>
    </div>
  )
}

export const estilos = e
