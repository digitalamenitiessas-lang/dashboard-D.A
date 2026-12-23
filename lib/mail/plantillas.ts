/**
 * Cómo se ven los mails que le llegan a un cliente.
 *
 * El mismo papel que los mails de la landing (franja negra arriba, tarjeta
 * blanca, pie gris) para que un cliente que nos conoció por el formulario
 * reconozca que es la misma empresa. Todo en tablas y estilos en línea:
 * Gmail y Outlook ignoran las hojas de estilo.
 *
 * Cada plantilla devuelve también el texto plano. Va en el mail (los
 * filtros de spam desconfían de un mail sin versión en texto) y es lo que
 * se guarda en `mails_enviados` como constancia de lo que se mandó.
 */

import type { Currency } from '@/lib/types'

const FIRMA = 'Digital Amenities'

export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** «USD 1.530,50». Con centavos y con el código siempre, como el recibo. */
export const importe = (monto: number, moneda: Currency) =>
  `${moneda} ${new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(monto)}`

const fechaLarga = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso))

/** «Hola Marcela» con el nombre de pila del contacto; «Hola» a secas si no hay. */
export function saludo(contacto: string | null | undefined): string {
  const nombre = (contacto ?? '').trim().split(/\s+/)[0]
  return nombre ? `Hola ${nombre}` : 'Hola'
}

/** Párrafos de texto plano → párrafos HTML. Una línea en blanco separa. */
function parrafosHtml(texto: string): string {
  return texto
    .trim()
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="color:#3f3f3f;line-height:1.7;margin:0 0 16px;font-size:15px;">${escaparHtml(p).replace(/\n/g, '<br>')}</p>`,
    )
    .join('')
}

function papel(opts: { etiqueta: string; titulo: string; cuerpoHtml: string }): string {
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaparHtml(opts.titulo)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:40px 20px;">
    <tr><td>
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08);">
        <tr><td style="background:#000;padding:28px 32px;">
          <p style="margin:0;color:rgba(255,255,255,0.55);font-size:12px;text-transform:uppercase;letter-spacing:0.12em;">${escaparHtml(opts.etiqueta)}</p>
          <h1 style="margin:6px 0 0;color:#fff;font-size:22px;font-weight:700;">${escaparHtml(opts.titulo)}</h1>
        </td></tr>
        <tr><td style="padding:28px 32px;">
          ${opts.cuerpoHtml}
        </td></tr>
        <tr><td style="padding:14px 32px;border-top:1px solid #f0f0f0;background:#fafafa;">
          <p style="margin:0;color:#999;font-size:12px;">${FIRMA} · Si tenés alguna consulta, respondé este mail.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

export interface MailArmado {
  asunto: string
  html: string
  texto: string
}

// ---------------------------------------------------------------------
// El recibo de un cobro
// ---------------------------------------------------------------------

export interface DatosRecibo {
  numero: number
  emitidoOn: string
  concepto: string
  importe: number
  moneda: Currency
  contacto: string
}

export const numeroRecibo = (n: number) => String(n).padStart(4, '0')

export function mailRecibo(r: DatosRecibo): MailArmado {
  const n = numeroRecibo(r.numero)
  const monto = importe(r.importe, r.moneda)
  const asunto = `Recibo N° ${n} · ${FIRMA}`

  const texto = [
    `${saludo(r.contacto)}, ¿cómo estás?`,
    `Te confirmamos que recibimos tu pago de ${monto} en concepto de «${r.concepto}». Te adjuntamos el recibo N° ${n}, del ${fechaLarga(r.emitidoOn)}.`,
    `¡Muchas gracias!`,
    `Saludos,\n${FIRMA}`,
  ].join('\n\n')

  const cuerpoHtml = `
    <p style="color:#3f3f3f;line-height:1.7;margin:0 0 16px;font-size:15px;">${escaparHtml(saludo(r.contacto))}, ¿cómo estás?</p>
    <p style="color:#3f3f3f;line-height:1.7;margin:0 0 20px;font-size:15px;">Te confirmamos que recibimos tu pago. Te adjuntamos el recibo en PDF.</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f6;border-radius:12px;margin:0 0 20px;">
      <tr><td style="padding:18px 20px;">
        <p style="margin:0;color:#888;font-size:11px;text-transform:uppercase;letter-spacing:0.1em;">Importe recibido</p>
        <p style="margin:4px 0 12px;color:#000;font-size:24px;font-weight:700;">${escaparHtml(monto)}</p>
        <p style="margin:0;color:#3f3f3f;font-size:14px;line-height:1.6;">${escaparHtml(r.concepto)}<br>
        <span style="color:#888;">Recibo N° ${n} · ${escaparHtml(fechaLarga(r.emitidoOn))}</span></p>
      </td></tr>
    </table>
    <p style="color:#3f3f3f;line-height:1.7;margin:0;font-size:15px;">¡Muchas gracias!<br>${FIRMA}</p>`

  return {
    asunto,
    texto,
    html: papel({ etiqueta: FIRMA, titulo: `Recibo N° ${n}`, cuerpoHtml }),
  }
}

// ---------------------------------------------------------------------
// Un mensaje escrito en la pantalla (recordatorio de pago, etc.)
//
// El texto lo revisó y quizás lo editó una persona antes de mandarlo: la
// plantilla sólo lo viste, no le agrega nada que la persona no haya visto.
// ---------------------------------------------------------------------

export function mailMensaje(asunto: string, texto: string): MailArmado {
  return {
    asunto,
    texto,
    html: papel({ etiqueta: FIRMA, titulo: asunto, cuerpoHtml: parrafosHtml(texto) }),
  }
}
