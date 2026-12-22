'use client'

import * as React from 'react'

import {
  ESCALA,
  ESFUERZOS,
  FILA_VACIA,
  HORIZONTES,
  NIVELES,
  numero,
  type Contenido,
  type Fila,
} from '@/lib/relevamiento/informes'
import {
  Dona,
  Escalera,
  Escalones,
  Mapa,
  Matriz,
  Meses,
  TONOS,
  Tramo,
  parteDe,
  tonoDe,
} from '@/components/relevamiento/graficos'
import { cn } from '@/lib/utils'
import e from './papel.module.css'

/** Qué se escribe en cada lugar de la fila, según el bloque. */
const PISTAS: Record<Contenido['tipo'], [string, string, string]> = {
  texto: ['', '', ''],
  cifras: ['Cifra', 'Qué mide', ''],
  barras: ['Categoría', 'Número', 'Unidad'],
  circuito: ['Paso', 'Quién o con qué', 'Qué puede fallar'],
  tarjetas: ['Hallazgo', 'Qué pasa', 'Cómo se resolvería'],
  tabla: ['Fila', 'Segunda columna', 'Tercera columna'],
  etapas: ['Etapa', 'Entregables, uno por renglón', 'Plazo'],
  lista: ['Qué hace falta', 'Quién y para cuándo', ''],
  mapa: ['Desde', 'Hasta', 'Qué viaja'],
  dona: ['Parte', 'Número', ''],
  matriz: ['Acción', 'Por qué', ''],
  plan: ['Acción', 'Qué se entrega', 'Responsable o de qué depende'],
  cronograma: ['Tarea', 'dd/mm/aaaa – dd/mm/aaaa', 'Qué queda listo'],
  automatizar: ['Paso', 'Qué se automatiza y cómo', ''],
  fuentes: ['Fuente', 'Qué aportó', 'Límite o qué falta'],
}
const ESTADO = { pendiente: 'Pendiente', en_curso: 'En curso', hecho: 'Hecho' } as const
const SIGUIENTE = { pendiente: 'en_curso', en_curso: 'hecho', hecho: 'pendiente' } as const
/** Qué quiere decir el nivel en cada bloque. */
const PRIORIDAD: Partial<Record<Contenido['tipo'], string>> = {
  tarjetas: 'Sin severidad',
  matriz: 'Sin impacto',
  barras: 'Sin destacar',
  mapa: 'Sin riesgo',
}
const TABLA = ['Necesidad', 'Qué proponemos', 'Qué cambia']

function Elegir({
  valor,
  opciones,
  etiqueta,
  onCambio,
}: {
  valor: string
  opciones: readonly string[]
  etiqueta: string
  onCambio: (v: string) => void
}) {
  return (
    <select className={e.elegir} aria-label={etiqueta} value={valor} onChange={(ev) => onCambio(ev.target.value)}>
      {opciones.includes(valor) ? null : <option value={valor}>{etiqueta}…</option>}
      {opciones.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  )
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

    const nivel = editar ? (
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
                  {n === 'ninguno' ? PRIORIDAD[tipo] : n[0].toUpperCase() + n.slice(1)}
                </option>
              ))}
            </select>
          ) : f.nivel !== 'ninguno' ? (
            <span className={cn(e.nivel, f.nivel === 'alta' && e.alta, f.nivel === 'media' && e.media)}>
              {f.nivel[0].toUpperCase() + f.nivel.slice(1)}
            </span>
          ) : null
    const elegir = (k: 'grupo' | 'extra', etiqueta: string, opciones: readonly string[]) => (
      <Elegir
        valor={f[k]}
        etiqueta={etiqueta}
        opciones={opciones}
        onCambio={(v) => onCambio?.({ filas: conCambio(i, { [k]: v }) })}
      />
    )

    if (tipo === 'mapa' || tipo === 'matriz') {
      return (
        <>
          <span className={cn(e.numero, tipo === 'mapa' && f.nivel === 'alta' && e.riesgo)}>{i + 1}</span>
          <div>
            {tipo === 'mapa' ? (
              <div className={e.punta}>
                {nombre}
                <span aria-label="hacia">→</span>
                <div className={e.nombre}>{campo(i, 'detalle')}</div>
              </div>
            ) : (
              <>
                {nombre}
                {detalle}
              </>
            )}
            {tipo === 'mapa' ? extra : null}
            {editar ? (
              <div className={e.controles}>
                {nivel}
                {tipo === 'matriz' ? elegir('grupo', 'Esfuerzo', ESFUERZOS) : null}
              </div>
            ) : null}
          </div>
        </>
      )
    }
    if (tipo === 'dona') {
      return (
        <>
          <i className={e.muestra} style={{ background: TONOS[i % TONOS.length] }} />
          {nombre}
          <div className={e.detalle}>{campo(i, 'detalle')}</div>
          <div className={e.parte}>{parteDe(filas, i)}</div>
        </>
      )
    }
    if (tipo === 'cronograma') {
      return (
        <>
          <div>
            {nombre}
            {detalle}
            {extra}
            {editar ? elegir('grupo', 'Horizonte', HORIZONTES) : null}
          </div>
          <Tramo fila={f} filas={filas} />
        </>
      )
    }
    if (tipo === 'automatizar') {
      return (
        <>
          <div>
            {nombre}
            {detalle}
            {editar ? (
              <div className={e.controles}>
                {elegir('grupo', 'Hoy', ESCALA)}→{elegir('extra', 'Puede llegar a', ESCALA)}
              </div>
            ) : null}
          </div>
          <Escalera fila={f} />
        </>
      )
    }
    if (tipo === 'plan') {
      return (
        <>
          <button
            type="button"
            className={e.estado}
            data-estado={f.estado}
            disabled={!onMarcar}
            title="Cambiar el estado"
            onClick={() => onMarcar?.(conCambio(i, { estado: SIGUIENTE[f.estado] }))}
          >
            {ESTADO[f.estado]}
          </button>
          {nombre}
          {detalle}
          {extra}
          {editar ? elegir('grupo', 'Horizonte', HORIZONTES) : null}
        </>
      )
    }
    if (tipo === 'fuentes') {
      return (
        <>
          <div>
            {nombre}
            <div className={e.clase}>
              <Campo
                valor={f.grupo}
                pista="Qué es"
                onCambio={onCambio && ((v) => onCambio({ filas: conCambio(i, { grupo: v }) }))}
              />
            </div>
          </div>
          <div className={e.detalle}>{campo(i, 'detalle')}</div>
          <div className={e.extra}>{campo(i, 'extra')}</div>
        </>
      )
    }

    if (tipo === 'barras') {
      // Un hueco dice más que una barra en cero: ese número hoy no existe.
      const hay = /\d/.test(f.detalle)
      return (
        <>
          <div>
            {nombre}
            {editar ? nivel : null}
          </div>
          <div className={e.pista}>
            <div
              className={e.barra}
              data-hueco={!hay}
              data-riesgo={f.nivel === 'alta'}
              title={`${f.titulo}: ${f.detalle} ${f.extra}`}
              style={{ width: hay ? `${(numero(f.detalle) / mayor) * 56}%` : '56%' }}
            />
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
          {nivel}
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

  const renglon = (f: Fila, i: number) => (
    <div key={i} className={e.fila}>
      {cuerpo(f, i)}
      {editar || f.fuente ? (
        <div className={e.fuente}>
          <Campo
            valor={editar ? f.fuente : `Fuente: ${f.fuente}`}
            pista="Fuente"
            onCambio={onCambio && ((v) => onCambio({ filas: conCambio(i, { fuente: v }) }))}
          />
        </div>
      ) : null}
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
  )

  const cuadros = () => {
    const lista = <div className={cn(e.filas, e[tipo])}>{filas.map(renglon)}</div>
    if (tipo === 'mapa') return <><Mapa filas={filas} />{lista}</>
    if (tipo === 'dona') return <div className={e.conAnillo}><Dona filas={filas} />{lista}</div>
    if (tipo === 'matriz') return <div className={e.conCuadro}><Matriz filas={filas} />{lista}</div>
    if (tipo === 'cronograma') {
      const usados = HORIZONTES.filter((h) => filas.some((f) => f.grupo === h))
      return (
        <>
          <div className={e.referencias}>
            {usados.map((h) => (
              <span key={h}>
                <i className={e.muestra} style={{ background: tonoDe(h) }} /> {h}
              </span>
            ))}
          </div>
          <Meses filas={filas} />
          {lista}
        </>
      )
    }
    if (tipo === 'automatizar') return <><Escalones />{lista}</>
    if (tipo === 'plan') {
      return (
        <div className={cn(e.filas, e.plan)}>
          {HORIZONTES.map((h, n) => {
            // Una acción sin horizonte va a la primera columna: que no desaparezca.
            const suyas = filas
              .map((f, i) => ({ f, i }))
              .filter(({ f }) => f.grupo === h || (n === 0 && !HORIZONTES.some((o) => o === f.grupo)))
            const hechas = suyas.filter(({ f }) => f.estado === 'hecho').length
            return (
              <div key={h} className={e.horizonte}>
                <div className={e.cabeza} style={{ borderColor: TONOS[n] }}>
                  <b>{h}</b>
                  <span>
                    {hechas} de {suyas.length}
                  </span>
                </div>
                {suyas.map(({ f, i }) => renglon(f, i))}
              </div>
            )
          })}
        </div>
      )
    }
    if (tipo === 'tabla') {
      const columnas = TABLA.map((c, i) => bloque.columnas[i] ?? c)
      return (
        <>
          <div className={cn(e.filas, e.encabezado)}>
            {columnas.map((c, i) => (
              <Campo
                key={i}
                valor={c}
                pista="Encabezado"
                onCambio={onCambio && ((v) => onCambio({ columnas: columnas.map((o, j) => (j === i ? v : o)) }))}
              />
            ))}
          </div>
          {lista}
        </>
      )
    }
    return lista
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
      {tipo !== 'texto' && filas.length ? cuadros() : null}
      {onCambio && tipo !== 'texto' ? (
        <button
          type="button"
          className="mt-4 rounded-md border border-[#d9dddd] bg-white px-3 py-1.5 text-sm hover:border-[#12707c]"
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
