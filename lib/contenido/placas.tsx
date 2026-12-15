/**
 * Las placas y las historias de una pieza, como elementos para `next/og`
 * (satori). Las dibuja `app/api/contenido/[id]/placa/[n]/route.ts`.
 *
 * La estética es la de digitalamenities.com.ar: papel #f1f0f1 y tinta
 * negra, Karla, títulos grandes y livianos con lo importante en negrita,
 * esquinas rectas, sin sombras, líneas finas. De los carruseles de casos
 * vienen el círculo punteado con la flecha, las filas numeradas y el chat.
 *
 * Satori entiende un CSS acotado: todo `div` con más de un hijo lleva
 * `display: flex`, no hay grid y los textos con negritas se arman palabra
 * por palabra para que corten bien. Los emojis se sacan: Karla no los
 * tiene y saldrían como cuadraditos.
 */

import type { CSSProperties, ReactElement } from 'react'

import {
  HERRAMIENTAS,
  ESPACIO_STICKER,
  SEGURO_HISTORIA,
  TAMANO,
  TEMAS,
  etiqueta,
  plantillaDe,
  urlHerramienta,
  type Pantalla,
  type Pieza,
  type Plantilla,
} from './datos'

export interface Marca {
  /** data: URIs de los SVG de `lib/contenido/marca/`. */
  logoNegro: string
  logoBlanco: string
  isoNegro: string
  isoBlanco: string
}

const TINTA = '#000'
const TINTA_2 = '#3f3f3f'
const TINTA_3 = '#6b6b6b'
const PAPEL = '#f1f0f1'
const LINEA = 'rgba(0,0,0,0.12)'
const OSCURO_2 = '#afafaf'
const LINEA_OSCURA = 'rgba(255,255,255,0.16)'


/* ------------------------------------------------------------------ */
/* Texto                                                               */
/* ------------------------------------------------------------------ */

export function limpiar(texto: string): string {
  return texto
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function lineas(texto: string): string[] {
  return limpiar(texto)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

/**
 * Un texto con *énfasis*, palabra por palabra: cada palabra es un span y
 * el contenedor envuelve. Así satori corta las líneas entre palabras y las
 * negritas quedan donde van.
 */
function Rico({
  texto,
  tamano,
  peso = 300,
  pesoFuerte = 800,
  color,
  interlineado = 1.04,
  tracking = -0.035,
  estilo,
}: {
  texto: string
  tamano: number
  peso?: number
  pesoFuerte?: number
  color?: string
  interlineado?: number
  tracking?: number
  estilo?: CSSProperties
}) {
  const palabras: { t: string; fuerte: boolean }[] = []
  texto.split('*').forEach((parte, i) => {
    for (const t of parte.split(/\s+/).filter(Boolean)) palabras.push({ t, fuerte: i % 2 === 1 })
  })
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        columnGap: Math.round(tamano * 0.21),
        fontSize: tamano,
        lineHeight: interlineado,
        letterSpacing: tamano * tracking,
        color,
        ...estilo,
      }}
    >
      {palabras.map((p, i) => (
        <span key={i} style={{ fontWeight: p.fuerte ? pesoFuerte : peso }}>
          {p.t}
        </span>
      ))}
    </div>
  )
}

/** Más largo, más chico: que el título siempre entre. */
function tamanoTitulo(texto: string, base: number): number {
  const n = texto.replace(/\*/g, '').length
  if (n <= 28) return base
  if (n <= 50) return Math.round(base * 0.86)
  if (n <= 80) return Math.round(base * 0.74)
  if (n <= 120) return Math.round(base * 0.62)
  return Math.round(base * 0.52)
}

/* ------------------------------------------------------------------ */
/* Piezas sueltas                                                      */
/* ------------------------------------------------------------------ */

/** El círculo punteado con la flecha, de los carruseles de casos. */
function Icono({ color, tamano = 96 }: { color: string; tamano?: number }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="57" fill="none" stroke={color} strokeWidth="2.4" strokeDasharray="7 7" />
      <path
        d="M44 76 L76 44 M50 44 H76 V70"
        fill="none"
        stroke={color}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Flecha({ color, tamano = 34 }: { color: string; tamano?: number }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 24 24">
      <path d="M4 12 H19 M13 6 L19 12 L13 18" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Tilde({ color, tamano = 34 }: { color: string; tamano?: number }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 24 24">
      <path d="M5 12.5 L10 17 L19 7" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Cruz({ color, tamano = 34 }: { color: string; tamano?: number }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 24 24">
      <path d="M7 7 L17 17 M17 7 L7 17" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Plantillas                                                          */
/* ------------------------------------------------------------------ */

interface Contexto {
  lineas: string[]
  oscuro: boolean
  historia: boolean
  ancho: number
  pieza: Pick<Pieza, 'tema' | 'herramienta' | 'formato'>
}

const tinta = (c: Contexto) => (c.oscuro ? '#fff' : TINTA)
const tinta2 = (c: Contexto) => (c.oscuro ? '#d4d4d4' : TINTA_2)
const tinta3 = (c: Contexto) => (c.oscuro ? OSCURO_2 : TINTA_3)
const linea = (c: Contexto) => (c.oscuro ? LINEA_OSCURA : LINEA)

function Portada(c: Contexto) {
  const [titulo = '', bajada] = c.lineas
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto' }}>
      <div
        style={{
          display: 'flex',
          fontSize: 26,
          letterSpacing: 6,
          color: tinta3(c),
          marginBottom: 30,
          textTransform: 'uppercase',
        }}
      >
        {etiqueta(TEMAS, c.pieza.tema)}
      </div>
      <Rico texto={titulo} tamano={tamanoTitulo(titulo, c.historia ? 124 : 116)} color={tinta(c)} />
      {bajada ? (
        <div
          style={{
            display: 'flex',
            marginTop: 40,
            paddingTop: 32,
            borderTop: `2px solid ${linea(c)}`,
            fontSize: 36,
            lineHeight: 1.42,
            color: tinta2(c),
          }}
        >
          {bajada.replace(/\*/g, '')}
        </div>
      ) : null}
    </div>
  )
}

function Encabezado(c: Contexto, titulo: string, base = 76) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 34 }}>
      <Icono color={tinta(c)} />
      <Rico texto={titulo} tamano={tamanoTitulo(titulo, base)} color={tinta(c)} />
    </div>
  )
}

function Texto(c: Contexto) {
  const [titulo = '', ...cuerpo] = c.lineas
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', marginBottom: 'auto' }}>
      {Encabezado(c, titulo, 84)}
      {cuerpo.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26, marginTop: 52 }}>
          {cuerpo.slice(0, 4).map((p, i) => (
            <Rico
              key={i}
              texto={p}
              tamano={cuerpo.join(' ').length > 220 ? 34 : 40}
              peso={400}
              pesoFuerte={700}
              color={tinta2(c)}
              interlineado={1.4}
              tracking={-0.005}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function Lista(c: Contexto) {
  const [titulo = '', ...items] = c.lineas
  const filas = items.slice(0, c.historia ? 6 : 6).map((l) => {
    const limpio = l.replace(/^([-•→>]|\d+[.)])\s*/, '')
    const [t, ...d] = limpio.split(/\s+[—–|]\s+|:\s+/)
    return { titulo: t, detalle: d.join(' — ') }
  })
  const chico = filas.length > 4 || filas.some((f) => f.detalle.length > 70)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', marginBottom: 'auto' }}>
      {Encabezado(c, titulo, 72)}
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 44, borderTop: `2px solid ${tinta(c)}` }}>
        {filas.map((f, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              gap: 28,
              padding: chico ? '22px 0' : '30px 0',
              borderBottom: `2px solid ${linea(c)}`,
            }}
          >
            <div style={{ display: 'flex', width: 64, fontSize: 30, color: tinta3(c), paddingTop: 6 }}>
              {String(i + 1).padStart(2, '0')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 6 }}>
              <Rico
                texto={f.titulo}
                tamano={chico ? 36 : 42}
                peso={700}
                pesoFuerte={800}
                color={tinta(c)}
                interlineado={1.2}
                tracking={-0.015}
              />
              {f.detalle ? (
                <div style={{ display: 'flex', fontSize: chico ? 28 : 31, lineHeight: 1.38, color: tinta2(c) }}>
                  {f.detalle.replace(/\*/g, '')}
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Chat(c: Contexto) {
  const [titulo = '', ...resto] = c.lineas
  const mensajes = resto
    .map((l) => {
      const m = l.match(/^([CN])\s*:\s*(.+)$/i)
      if (!m) return null
      return { deCliente: m[1].toUpperCase() === 'C', texto: m[2].replace(/\*/g, '') }
    })
    .filter((m): m is { deCliente: boolean; texto: string } => !!m)
    .slice(0, c.historia ? 7 : 6)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', marginBottom: 'auto', gap: 44 }}>
      <Rico texto={titulo} tamano={tamanoTitulo(titulo, 72)} color={tinta(c)} />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          background: '#0b0b0b',
          color: '#fff',
          padding: '30px 34px 36px',
          border: c.oscuro ? `2px solid ${LINEA_OSCURA}` : 'none',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: 22,
            borderBottom: `2px solid ${LINEA_OSCURA}`,
            fontSize: 28,
          }}
        >
          <div style={{ display: 'flex', fontWeight: 700, fontSize: 30 }}>WhatsApp</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: OSCURO_2 }}>
            <div style={{ display: 'flex', width: 14, height: 14, borderRadius: 7, background: '#7bd88f' }} />
            en línea
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 26 }}>
          {mensajes.map((m, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                alignSelf: m.deCliente ? 'flex-start' : 'flex-end',
                maxWidth: '80%',
                padding: '18px 26px',
                borderRadius: 24,
                borderBottomLeftRadius: m.deCliente ? 6 : 24,
                borderBottomRightRadius: m.deCliente ? 24 : 6,
                background: m.deCliente ? 'rgba(255,255,255,0.14)' : '#fff',
                color: m.deCliente ? '#fff' : TINTA,
                fontSize: 29,
                lineHeight: 1.36,
              }}
            >
              {m.texto}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Dato(c: Contexto) {
  const [grande = '', que = '', explicacion] = c.lineas
  const n = grande.replace(/\*/g, '').length
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', marginBottom: 'auto' }}>
      <div
        style={{
          display: 'flex',
          fontSize: n <= 4 ? 300 : n <= 8 ? 230 : n <= 14 ? 160 : 120,
          fontWeight: 800,
          letterSpacing: -0.05 * (n <= 4 ? 300 : 200),
          lineHeight: 0.95,
          color: tinta(c),
        }}
      >
        {grande.replace(/\*/g, '')}
      </div>
      <div style={{ display: 'flex', marginTop: 40, paddingTop: 34, borderTop: `2px solid ${tinta(c)}` }}>
        <Rico texto={que} tamano={tamanoTitulo(que, 58)} color={tinta(c)} interlineado={1.12} tracking={-0.02} />
      </div>
      {explicacion ? (
        <div style={{ display: 'flex', marginTop: 28, fontSize: 34, lineHeight: 1.42, color: tinta3(c) }}>
          {explicacion.replace(/\*/g, '')}
        </div>
      ) : null}
    </div>
  )
}

function AntesDespues(c: Contexto) {
  const [titulo = '', ...resto] = c.lineas
  const antes: string[] = []
  const despues: string[] = []
  for (const l of resto) {
    const m = l.match(/^(antes|despu[eé]s)\s*:\s*(.+)$/i)
    if (!m) continue
    ;(m[1].toLowerCase() === 'antes' ? antes : despues).push(m[2].replace(/\*/g, ''))
  }
  const caja = (titulo: string, items: string[], negra: boolean) => (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        padding: '34px 40px',
        background: negra ? TINTA : '#fff',
        color: negra ? '#fff' : TINTA,
        border: negra ? `2px solid ${c.oscuro ? LINEA_OSCURA : TINTA}` : `2px solid ${LINEA}`,
      }}
    >
      <div style={{ display: 'flex', fontSize: 24, letterSpacing: 6, color: negra ? OSCURO_2 : TINTA_3 }}>
        {titulo}
      </div>
      {items.slice(0, 3).map((t, i) => (
        <div key={i} style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', paddingTop: 4 }}>
            {negra ? <Tilde color="#7bd88f" /> : <Cruz color={TINTA_3} />}
          </div>
          <div style={{ display: 'flex', flex: 1, fontSize: 34, lineHeight: 1.34 }}>{t}</div>
        </div>
      ))}
    </div>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', marginBottom: 'auto', gap: 40 }}>
      <Rico texto={titulo} tamano={tamanoTitulo(titulo, 72)} color={tinta(c)} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {caja('ANTES', antes, false)}
        {caja('DESPUÉS', despues, true)}
      </div>
    </div>
  )
}

function Cierre(c: Contexto) {
  const [invitacion = '', frase] = c.lineas
  const herramienta = HERRAMIENTAS.find((h) => h.slug === c.pieza.herramienta)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', marginBottom: 'auto' }}>
        <Rico texto={invitacion} tamano={tamanoTitulo(invitacion, 112)} color={tinta(c)} />
        {frase ? (
          <div style={{ display: 'flex', marginTop: 36, fontSize: 38, lineHeight: 1.4, color: tinta2(c) }}>
            {frase.replace(/\*/g, '')}
          </div>
        ) : null}
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          padding: '40px 46px',
          background: c.oscuro ? '#fff' : TINTA,
          color: c.oscuro ? TINTA : '#fff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, letterSpacing: -0.6 }}>
            Escribinos
          </div>
          <Flecha color={c.oscuro ? TINTA : '#fff'} tamano={46} />
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: herramienta ? 'column' : 'row',
            justifyContent: 'space-between',
            gap: 8,
            fontSize: herramienta ? 28 : 30,
            color: c.oscuro ? TINTA_2 : '#cfcfcf',
          }}
        >
          <span>@digital.amenities</span>
          <span>
            {herramienta
              ? urlHerramienta(herramienta.slug).replace('https://', '')
              : 'digitalamenities.com.ar'}
          </span>
        </div>
      </div>
    </div>
  )
}

const DIBUJO: Record<Plantilla, (c: Contexto) => ReactElement> = {
  portada: Portada,
  texto: Texto,
  lista: Lista,
  chat: Chat,
  dato: Dato,
  antes_despues: AntesDespues,
  cierre: Cierre,
}

/** Las de fondo negro. El resto va sobre papel. */
const OSCURAS: Plantilla[] = ['portada', 'dato', 'cierre']

/* ------------------------------------------------------------------ */
/* La placa entera                                                     */
/* ------------------------------------------------------------------ */

export function dibujarPlaca({
  pieza,
  indice,
  marca,
}: {
  pieza: Pick<Pieza, 'tema' | 'herramienta' | 'formato' | 'pantallas'>
  indice: number
  marca: Marca
}): { elemento: ReactElement; ancho: number; alto: number } | null {
  const tamano = TAMANO[pieza.formato]
  const pantalla: Pantalla | undefined = pieza.pantallas[indice]
  if (!tamano || !pantalla) return null
  const total = pieza.pantallas.length
  const plantilla = plantillaDe(pantalla, indice, total)
  const historia = pieza.formato === 'historias'
  const oscuro = OSCURAS.includes(plantilla)
  const c: Contexto = {
    lineas: lineas(pantalla.texto),
    oscuro,
    historia,
    ancho: tamano.ancho,
    pieza,
  }
  const margen = 88
  const conSticker = historia && !!pantalla.sticker

  const elemento = (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        width: tamano.ancho,
        height: tamano.alto,
        padding: historia
          ? `${SEGURO_HISTORIA.arriba}px ${margen}px ${SEGURO_HISTORIA.abajo}px`
          : `${margen}px ${margen}px 72px`,
        background: oscuro
          ? 'radial-gradient(110% 70% at 85% 0%, #262626 0%, #0d0d0d 48%, #000 100%)'
          : `radial-gradient(120% 80% at 20% 0%, #fafafa 0%, ${PAPEL} 55%, #e6e5e6 100%)`,
        color: tinta(c),
        fontFamily: 'Karla',
        overflow: 'hidden',
      }}
    >
      {/* El isologo grande, cortado contra el borde, en las oscuras. */}
      {oscuro ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={marca.isoBlanco}
          alt=""
          width={760}
          height={996}
          style={{ position: 'absolute', right: -250, bottom: historia ? 220 : -170, opacity: 0.06 }}
        />
      ) : (
        <div
          style={{
            position: 'absolute',
            right: 44,
            bottom: historia ? 250 : -10,
            display: 'flex',
            fontSize: 360,
            fontWeight: 800,
            letterSpacing: -18,
            color: 'rgba(0,0,0,0.045)',
          }}
        >
          {String(indice + 1).padStart(2, '0')}
        </div>
      )}

      {/* Encabezado: logo y número de placa. */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 56 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={oscuro ? marca.logoBlanco : marca.logoNegro} alt="" height={34} width={249} />
        {total > 1 ? (
          <div style={{ display: 'flex', fontSize: 26, letterSpacing: 3, color: tinta3(c) }}>
            {String(indice + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </div>
        ) : null}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, paddingTop: 40 }}>
        {DIBUJO[plantilla](c)}
      </div>

      {conSticker ? <div style={{ display: 'flex', height: ESPACIO_STICKER, flexShrink: 0 }} /> : null}

      {/* Pie: la cuenta y, en la portada de un carrusel, la invitación a deslizar. */}
      {!historia && plantilla !== 'cierre' ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: 36,
            fontSize: 26,
            letterSpacing: 2,
            color: tinta3(c),
          }}
        >
          <span>@digital.amenities</span>
          {indice === 0 && total > 1 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              Deslizá
              <Flecha color={tinta3(c)} tamano={30} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )

  return { elemento, ancho: tamano.ancho, alto: tamano.alto }
}
