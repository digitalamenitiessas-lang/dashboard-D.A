/**
 * «Llenar la semana»: le pide a la IA una idea para cada lugar vacío de la
 * semana (historias martes y jueves, post el miércoles).
 *
 * No guarda nada: devuelve las ideas y la pantalla las crea como piezas en
 * estado `idea`, para que alguien las apruebe o las descarte. El historial
 * lo lee de la base con la sesión de quien pide, así la pantalla no tiene
 * que mandarlo y no se puede inflar el pedido.
 */

import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { respuestaDeErrorIA } from '@/lib/ia/openrouter'
import { proponerSemana } from '@/lib/contenido/ia'
import {
  HERRAMIENTAS,
  aPieza,
  diaIso,
  lugaresDeSemana,
  sumarDias,
  tipoDe,
} from '@/lib/contenido/datos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Cuántas semanas para atrás mira la IA para no repetirse. */
const SEMANAS_DE_HISTORIAL = 10
const TOPE_INDICACION = 1000

const error = (status: number, codigo: string, mensaje: string) =>
  NextResponse.json({ codigo, error: mensaje }, { status })

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return error(401, 'sin_sesion', 'Se venció la sesión. Recargá la página.')

  let cuerpo: { lunes?: unknown; indicacion?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return error(400, 'entrada', 'No se entendió el pedido.')
  }

  const lunes = typeof cuerpo.lunes === 'string' ? cuerpo.lunes : ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lunes) || diaIso(lunes) !== 1) {
    return error(400, 'entrada', 'Falta la semana.')
  }
  const indicacion =
    typeof cuerpo.indicacion === 'string' ? cuerpo.indicacion.trim().slice(0, TOPE_INDICACION) : ''

  const desde = sumarDias(lunes, -7 * SEMANAS_DE_HISTORIAL)
  const { data, error: errDb } = await supabase
    .from('contenido_piezas')
    .select('*')
    .or(`fecha.gte.${desde},and(fecha.is.null,created_at.gte.${desde})`)
    .order('fecha', { ascending: true, nullsFirst: false })
    .limit(120)
  if (errDb) {
    console.error('[contenido/semana] base:', errDb)
    return error(500, 'base', 'No se pudo leer el historial de contenido.')
  }
  const piezas = (data ?? []).map(aPieza)

  // Sólo los lugares sin pieza y sin ideas pendientes: si ya hay una idea
  // esperando, primero se decide esa.
  const vacios = lugaresDeSemana(lunes, piezas).filter((l) => !l.pieza && l.propuestas.length === 0)
  if (vacios.length === 0) {
    return error(409, 'completa', 'Esa semana ya tiene todo cubierto o con ideas para decidir.')
  }

  try {
    const { datos, uso, modelo } = await proponerSemana({
      lugares: vacios,
      // Todo, incluida la misma semana: lo que ya está programado también
      // cuenta para no repetir tema.
      historial: piezas,
      indicacion,
    })
    console.log(`[contenido/semana] ${modelo} · ${uso.entrada} in / ${uso.salida} out`)

    // El modelo a veces cambia una fecha o le pone a las historias formato
    // de post. Se acomoda acá: cada lugar vacío se queda con la idea de su
    // fecha y su tipo, o con la primera que sobre del tipo correcto.
    const sobrantes = [...datos.ideas]
    const ideas = vacios.flatMap((l) => {
      let i = sobrantes.findIndex((x) => x.fecha === l.fecha && tipoDe(x.formato) === l.tipo)
      if (i < 0) i = sobrantes.findIndex((x) => tipoDe(x.formato) === l.tipo)
      if (i < 0) return []
      const [idea] = sobrantes.splice(i, 1)
      const herramienta =
        idea.tema === 'amenities_gratis' && HERRAMIENTAS.some((h) => h.slug === idea.herramienta)
          ? idea.herramienta
          : null
      return [{ ...idea, fecha: l.fecha, herramienta }]
    })

    return NextResponse.json({ ideas, uso })
  } catch (e) {
    return respuestaDeErrorIA(e, 'contenido/semana', 'proponer la semana')
  }
}
