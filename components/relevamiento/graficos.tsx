import * as React from 'react'

import {
  ESCALA,
  ESFUERZOS,
  HORIZONTES,
  fechas,
  numero,
  type Fila,
} from '@/lib/relevamiento/informes'
import e from './papel.module.css'

/** Un solo tono, de claro a oscuro: las etapas y las partes tienen orden. */
export const TONOS = ['#93d3dc', '#3f9fac', '#0f6470', '#062b31', '#9aa5a7']
export const tonoDe = (grupo: string) =>
  TONOS[Math.max(0, HORIZONTES.indexOf(grupo as (typeof HORIZONTES)[number]))]

const porcentaje = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })

/* ---------------------------------------------------------------- */
/* Mapa de conexiones                                                */
/* ---------------------------------------------------------------- */

const NODO = { ancho: 156, alto: 60, columna: 250, renglon: 104 }

function enRenglones(texto: string, tope = 18) {
  const r: string[] = ['']
  for (const p of texto.split(/\s+/)) {
    const ultimo = r[r.length - 1]
    if (ultimo && (ultimo + ' ' + p).length > tope) r.push(p)
    else r[r.length - 1] = (ultimo + ' ' + p).trim()
  }
  return r.slice(0, 3)
}

/**
 * Las filas son las flechas; los nodos salen de sus puntas. La flecha que
 * cierra un círculo con las anteriores es una vuelta y pasa por abajo. Los textos
 * van en la lista numerada, así no se pisan con las líneas.
 */
export function Mapa({ filas }: { filas: Fila[] }) {
  // El editor y la presentación dibujan el mismo mapa a la vez: cada uno con sus puntas.
  const punta = React.useId()
  const flechas = filas
    .map((f, i) => ({ desde: f.titulo.trim(), hasta: f.detalle.trim(), n: i + 1, riesgo: f.nivel === 'alta', que: f.extra }))
    .filter((f) => f.desde && f.hasta && f.desde !== f.hasta)
  if (!flechas.length) return null

  const nombres = [...new Set(flechas.flatMap((f) => [f.desde, f.hasta]))]
  const capa = new Map(nombres.map((n) => [n, 0]))
  const adelante: typeof flechas = []
  const llega = (a: string, b: string): boolean =>
    a === b || adelante.some((f) => f.desde === a && llega(f.hasta, b))
  for (const f of flechas) if (!llega(f.hasta, f.desde)) adelante.push(f)
  for (let v = 0; v < nombres.length; v++) {
    for (const f of adelante) capa.set(f.hasta, Math.max(capa.get(f.hasta)!, capa.get(f.desde)! + 1))
  }
  // Quien solo manda se dibuja al lado de quien recibe, no al principio de todo.
  for (const n of nombres) {
    if (!adelante.some((f) => f.hasta === n)) {
      capa.set(n, Math.min(...adelante.filter((f) => f.desde === n).map((f) => capa.get(f.hasta)! - 1)))
    }
  }
  const capas = Math.max(...capa.values()) + 1
  // Los que tienen una vuelta van abajo, para que la línea no pase por detrás de otro.
  const conVuelta = (n: string) =>
    flechas.some((f) => (f.desde === n || f.hasta === n) && capa.get(f.hasta)! <= capa.get(f.desde)!)
  const porCapa = Array.from({ length: capas }, (_, c) => {
    const suyos = nombres.filter((n) => capa.get(n) === c)
    return [...suyos.filter((n) => !conVuelta(n)), ...suyos.filter(conVuelta)]
  })
  const ultimo = (n: string) => porCapa[capa.get(n)!].at(-1) === n
  const renglones = Math.max(...porCapa.map((c) => c.length))
  const saltos = flechas.some((f) => capa.get(f.hasta)! - capa.get(f.desde)! > 1)
  const arriba = saltos ? 70 : 12
  const altoNodos = renglones * NODO.renglon
  const pos = new Map<string, { x: number; y: number }>()
  porCapa.forEach((c, x) =>
    c.forEach((n, y) =>
      pos.set(n, {
        x: 12 + x * NODO.columna,
        y: arriba + (altoNodos - c.length * NODO.renglon) / 2 + y * NODO.renglon + (NODO.renglon - NODO.alto) / 2,
      }),
    ),
  )
  const vueltas = flechas.filter((f) => capa.get(f.hasta)! <= capa.get(f.desde)!).length
  const ancho = 24 + (capas - 1) * NODO.columna + NODO.ancho
  const alto = arriba + altoNodos + (vueltas ? 34 + vueltas * 26 : 8)

  let vuelta = 0
  const iguales = new Map<string, number>()
  const lineas = flechas.map((f) => {
    const a = pos.get(f.desde)!
    const b = pos.get(f.hasta)!
    const par = `${f.desde}>${f.hasta}`
    const k = iguales.get(par) ?? 0
    iguales.set(par, k + 1)
    const total = flechas.filter((o) => o.desde === f.desde && o.hasta === f.hasta).length
    const corrida = (k - (total - 1) / 2) * 30
    const salto = capa.get(f.hasta)! - capa.get(f.desde)!
    if (salto <= 0) {
      const piso = arriba + altoNodos + 8 + ++vuelta * 26
      // Si hay otro nodo debajo, la línea baja o sube por el pasillo del costado.
      const sale = ultimo(f.desde)
      const entra = ultimo(f.hasta)
      const x1 = sale ? a.x + NODO.ancho / 2 + 14 : a.x + NODO.ancho + 24
      const x2 = entra ? b.x + NODO.ancho / 2 - (salto === 0 ? -14 : 14) : b.x + NODO.ancho + 14
      const lado = x2 < x1 ? 10 : -10
      const inicio = sale
        ? `M${x1},${a.y + NODO.alto}`
        : `M${a.x + NODO.ancho},${a.y + NODO.alto - 12} L${x1},${a.y + NODO.alto - 12}`
      const fin = entra
        ? `L${x2},${b.y + NODO.alto + 7}`
        : `L${x2},${b.y + NODO.alto - 12} L${b.x + NODO.ancho + 7},${b.y + NODO.alto - 12}`
      return {
        ...f,
        d: `${inicio} L${x1},${piso - 10} Q${x1},${piso} ${x1 - lado},${piso} L${x2 + lado},${piso} Q${x2},${piso} ${x2},${piso - 10} ${fin}`,
        x: (x1 + x2) / 2,
        y: piso,
      }
    }
    if (salto > 1) {
      const x1 = a.x + NODO.ancho / 2
      const x2 = b.x + NODO.ancho / 2
      const techo = 18
      return {
        ...f,
        d: `M${x1},${a.y} C${x1},${techo} ${x1},${techo} ${x1 + 60},${techo} L${x2 - 60},${techo} C${x2},${techo} ${x2},${techo} ${x2},${b.y - 7}`,
        x: (x1 + x2) / 2,
        y: techo,
      }
    }
    const x1 = a.x + NODO.ancho
    const y1 = a.y + NODO.alto / 2 + corrida
    const x2 = b.x - 7
    const y2 = b.y + NODO.alto / 2 + corrida
    const m = (x1 + x2) / 2
    return { ...f, d: `M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}`, x: m, y: (y1 + y2) / 2 }
  })

  return (
    <div className={e.lienzo}>
      <svg
        viewBox={`0 0 ${ancho} ${alto}`}
        style={{ minWidth: Math.min(ancho, 640), maxWidth: ancho * 1.25 }}
        role="img"
        aria-label={flechas.map((f) => `${f.n}: de ${f.desde} a ${f.hasta}`).join('. ')}
      >
        <defs>
          {['#141414', '#b3301f'].map((c, i) => (
            <marker key={c} id={`${punta}-${i}`} viewBox="0 0 8 8" refX="1" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill={c} />
            </marker>
          ))}
        </defs>
        {lineas.map((l) => (
          <path key={l.n} d={l.d} fill="none" stroke={l.riesgo ? '#b3301f' : '#141414'} strokeWidth="2" markerEnd={`url(#${punta}-${l.riesgo ? 1 : 0})`} />
        ))}
        {nombres.map((n) => {
          const p = pos.get(n)!
          const r = enRenglones(n)
          return (
            <g key={n}>
              <rect x={p.x} y={p.y} width={NODO.ancho} height={NODO.alto} rx="8" fill="#dff1f3" stroke="#12707c" strokeWidth="1.5" />
              <text textAnchor="middle" fontSize="15" fontWeight="700" fill="#141414">
                {r.map((t, i) => (
                  <tspan key={i} x={p.x + NODO.ancho / 2} y={p.y + NODO.alto / 2 + 5 + (i - (r.length - 1) / 2) * 17}>
                    {t}
                  </tspan>
                ))}
              </text>
            </g>
          )
        })}
        {lineas.map((l) => (
          <g key={l.n}>
            <title>{`${l.desde} → ${l.hasta}: ${l.que}`}</title>
            <circle cx={l.x} cy={l.y} r="12" fill={l.riesgo ? '#b3301f' : '#141414'} stroke="#fff" strokeWidth="2" />
            <text x={l.x} y={l.y + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">
              {l.n}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

/* ---------------------------------------------------------------- */
/* Partes de un total                                                */
/* ---------------------------------------------------------------- */

export const parteDe = (filas: Fila[], i: number) => {
  const total = filas.reduce((t, f) => t + numero(f.detalle), 0)
  return total ? `${porcentaje((numero(filas[i].detalle) / total) * 100)} %` : ''
}

export function Dona({ filas }: { filas: Fila[] }) {
  const total = filas.reduce((t, f) => t + numero(f.detalle), 0)
  if (!total) return null
  const vuelta = 2 * Math.PI * 70
  const partes = filas.map((f) => (numero(f.detalle) / total) * vuelta)
  return (
    <svg viewBox="0 0 200 200" className={e.anillo} role="img" aria-label={filas.map((f, i) => `${f.titulo}: ${parteDe(filas, i)}`).join('. ')}>
      {partes.map((largo, i) =>
        largo > 0 ? (
          <circle
            key={i}
            cx="100"
            cy="100"
            r="70"
            fill="none"
            stroke={TONOS[i % TONOS.length]}
            strokeWidth="34"
            strokeDasharray={`${Math.max(1, largo - 3)} ${vuelta}`}
            strokeDashoffset={-partes.slice(0, i).reduce((t, p) => t + p, 0)}
            transform="rotate(-90 100 100)"
          >
            <title>{`${filas[i].titulo}: ${filas[i].detalle} (${parteDe(filas, i)})`}</title>
          </circle>
        ) : null,
      )}
      <text x="100" y="109" textAnchor="middle" fontSize="28" fontWeight="800" fill="#141414">
        {porcentaje(total)}
      </text>
    </svg>
  )
}

/* ---------------------------------------------------------------- */
/* Impacto y esfuerzo                                                */
/* ---------------------------------------------------------------- */

export function Matriz({ filas }: { filas: Fila[] }) {
  const impactos = ['alta', 'media', 'baja'] as const
  return (
    <div className={e.cuadro}>
      <span className={e.ejeY}>Impacto</span>
      {impactos.map((imp) => (
        <div key={imp} className={e.cuadroFila}>
          <span className={e.marca}>{{ alta: 'Alto', media: 'Medio', baja: 'Bajo' }[imp]}</span>
          {ESFUERZOS.map((esf) => (
            <div key={esf} className={e.celda} data-primero={imp === 'alta' && esf === 'Bajo'}>
              {imp === 'alta' && esf === 'Bajo' ? <small>Empezar acá</small> : null}
              {filas.map((f, i) =>
                f.nivel === imp && f.grupo === esf ? (
                  <b key={i} title={f.titulo}>
                    {i + 1}
                  </b>
                ) : null,
              )}
            </div>
          ))}
        </div>
      ))}
      <div className={e.cuadroFila}>
        <span />
        {ESFUERZOS.map((esf) => (
          <span key={esf} className={e.marca}>
            {esf}
          </span>
        ))}
      </div>
      <span className={e.ejeX}>Esfuerzo</span>
    </div>
  )
}

/* ---------------------------------------------------------------- */
/* Cronograma                                                        */
/* ---------------------------------------------------------------- */

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** El período que cubren las filas, de a meses enteros. */
export function periodo(filas: Fila[]) {
  const dias = filas.flatMap((f) => fechas(f.detalle))
  if (!dias.length) return null
  const a = new Date(Math.min(...dias) * 86_400_000)
  const b = new Date(Math.max(...dias) * 86_400_000)
  const cantidad = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() + 1
  const mes = (i: number) => Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + i, 1) / 86_400_000
  const inicio = mes(0)
  const largo = mes(cantidad) - inicio
  return {
    inicio,
    largo,
    meses: Array.from({ length: cantidad }, (_, i) => ({
      nombre: MESES[(a.getUTCMonth() + i) % 12],
      ancho: ((mes(i + 1) - mes(i)) / largo) * 100,
    })),
  }
}

export function Meses({ filas }: { filas: Fila[] }) {
  const p = periodo(filas)
  if (!p) return null
  return (
    <div className={e.meses} aria-hidden>
      <span />
      <div>
        {p.meses.map((m, i) => (
          <span key={i} style={{ width: `${m.ancho}%` }}>
            {m.nombre}
          </span>
        ))}
      </div>
    </div>
  )
}

export function Tramo({ fila, filas }: { fila: Fila; filas: Fila[] }) {
  const p = periodo(filas)
  const f = fechas(fila.detalle)
  if (!p) return null
  const desde = f.length ? ((f[0] - p.inicio) / p.largo) * 100 : 0
  const ancho = f.length > 1 ? ((f[f.length - 1] - f[0] + 1) / p.largo) * 100 : 0
  return (
    <div className={e.via} title={`${fila.titulo}: ${fila.detalle}`}>
      {p.meses.map((m, i) => (
        <i key={i} style={{ width: `${m.ancho}%` }} />
      ))}
      {f.length > 1 ? (
        <b style={{ left: `${desde}%`, width: `${ancho}%`, background: tonoDe(fila.grupo) }} />
      ) : f.length ? (
        <b data-hito style={{ left: `${desde}%`, background: tonoDe(fila.grupo) }} />
      ) : null}
    </div>
  )
}

/* ---------------------------------------------------------------- */
/* Automatización                                                    */
/* ---------------------------------------------------------------- */

export function Escalones() {
  return (
    <div className={e.escalones} aria-hidden>
      <span />
      <div>
        {ESCALA.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
    </div>
  )
}

export function Escalera({ fila }: { fila: Fila }) {
  const hoy = ESCALA.indexOf(fila.grupo as (typeof ESCALA)[number])
  const meta = ESCALA.indexOf(fila.extra as (typeof ESCALA)[number])
  const en = (i: number) => 12.5 + i * 25
  const texto = `Hoy: ${fila.grupo || 'sin definir'}. Puede llegar a: ${fila.extra || 'sin definir'}`
  return (
    <div className={e.escalera} role="img" aria-label={texto} title={texto}>
      {ESCALA.map((s, i) => (
        <i key={s} style={{ left: `${en(i)}%` }} />
      ))}
      {hoy >= 0 && meta > hoy ? <u style={{ left: `${en(hoy)}%`, width: `${en(meta) - en(hoy)}%` }} /> : null}
      {hoy >= 0 ? <b data-hoy style={{ left: `${en(hoy)}%` }} /> : null}
      {meta >= 0 && meta !== hoy ? <b style={{ left: `${en(meta)}%` }} /> : null}
    </div>
  )
}
