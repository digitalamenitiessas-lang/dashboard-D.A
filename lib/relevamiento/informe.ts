import { ESTADOS, REGISTROS, SECCIONES, type Estado } from './guia'
import type { Datos, Items } from './datos'

/**
 * El relevamiento entero como Markdown: lo que se pega en un documento, se
 * manda por WhatsApp o se le pasa a Claude para arrancar el diseño del
 * sistema. Lleva también lo que quedó sin responder, porque saber qué falta
 * es parte del resultado.
 */

const texto = (v: Datos[string]) => (typeof v === 'string' ? v.trim() : '')
const listaDe = (v: Datos[string]) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

export function armarInforme(titulo: string, cliente: string, items: Items): string {
  const lineas: string[] = [`# Relevamiento: ${titulo}`]
  if (cliente) lineas.push(`Cliente: ${cliente}`)
  lineas.push(`Exportado: ${new Date().toLocaleString('es-AR')}`, '')

  const abiertas: string[] = []

  for (const seccion of SECCIONES) {
    lineas.push(`## ${seccion.titulo}`, '')
    for (const p of seccion.preguntas) {
      const d = items[`p:${p.id}`] ?? {}
      const estado = (d.estado as Estado) ?? 'pendiente'
      const marcadas = listaDe(d.marcadas)
      const respuesta = texto(d.respuesta)
      const fuente = texto(d.fuente)
      if (estado === 'no_aplica' && !respuesta && !marcadas.length) continue
      lineas.push(`**${p.texto}**`)
      if (marcadas.length) lineas.push(marcadas.map((m) => '- ' + m).join('\n'))
      if (respuesta) lineas.push(respuesta)
      const notas = [
        estado !== 'respondida' ? ESTADOS.find((e) => e.value === estado)?.label : '',
        fuente ? `Fuente: ${fuente}` : '',
      ].filter(Boolean)
      if (notas.length) lineas.push(`_${notas.join(' · ')}_`)
      lineas.push('')
      if (estado === 'pendiente' || estado === 'a_confirmar') {
        abiertas.push(`- ${p.clave ? '**[clave]** ' : ''}${p.texto} (${seccion.titulo})`)
      }
    }
  }

  for (const registro of REGISTROS) {
    const prefijo = `r:${registro.id}:`
    const filas = Object.entries(items)
      .filter(([clave, d]) => clave.startsWith(prefijo) && !d.borrado)
      .map(([, d]) => d)
      .sort((a, b) => String(a.creado ?? '').localeCompare(String(b.creado ?? '')))
    if (!filas.length) continue
    lineas.push(`## ${registro.titulo}`, '')
    const campoTitulo = registro.campos.find((c) => c.titulo) ?? registro.campos[0]
    for (const fila of filas) {
      lineas.push(`### ${texto(fila[campoTitulo.id]) || `(${registro.singular} sin título)`}`)
      for (const campo of registro.campos) {
        if (campo === campoTitulo) continue
        const valor = texto(fila[campo.id])
        if (valor) lineas.push(`- ${campo.label}: ${valor.replace(/\n+/g, ' ')}`)
      }
      lineas.push('')
    }
  }

  const transcriptos = Object.entries(items)
    .filter(([clave, d]) => clave.startsWith('a:') && !d.borrado && texto(d.transcripcion))
    .map(([, d]) => d)
    .sort((a, b) => String(a.creado ?? '').localeCompare(String(b.creado ?? '')))
  if (transcriptos.length) {
    lineas.push('## Audios (transcripción automática)', '')
    for (const d of transcriptos) {
      lineas.push(`### ${texto(d.nombre) || 'Audio'}`)
      const autor = texto(d.autor)
      if (autor) lineas.push(`_Subido por ${autor}_`)
      lineas.push('', texto(d.transcripcion), '')
    }
  }

  if (abiertas.length) {
    lineas.push('## Quedó sin responder', '', ...abiertas, '')
  }

  return lineas.join('\n')
}
