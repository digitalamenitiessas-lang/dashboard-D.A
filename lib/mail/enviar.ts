import 'server-only'

/**
 * El único lugar que habla con Resend.
 *
 * Es la misma cuenta y el mismo dominio verificado (digitalamenities.com.ar)
 * que usa el formulario de la landing. Se llama a la API por `fetch` y no
 * con la librería `resend`: es un solo POST, y una dependencia menos es un
 * `pnpm install` menos que se puede romper en el VPS.
 *
 * Variables (en el `.env.local` del servidor; ninguna lleva NEXT_PUBLIC_,
 * así que se leen al arrancar y no hace falta recompilar para cambiarlas):
 *
 *   RESEND_API_KEY     Obligatoria. La misma clave que la landing.
 *   MAIL_FROM          Remitente. Por defecto administracion@ del dominio.
 *   MAIL_RESPONDER_A   Adonde van las respuestas del cliente. Por defecto la
 *                      casilla del equipo, la misma que recibe las consultas
 *                      de la landing.
 *   MAIL_COPIA_A       Copia oculta de cada mail, para que quede todo en la
 *                      casilla del equipo. Vacía = sin copia. Por defecto,
 *                      la misma que MAIL_RESPONDER_A.
 *   MAIL_REDIRIGIR_A   PRUEBAS. Si tiene valor, todo mail va a esa dirección
 *                      en vez de al cliente, con «[PRUEBA]» en el asunto y
 *                      sin copia oculta. Nunca en producción.
 */

const FROM_POR_DEFECTO = 'Digital Amenities <administracion@digitalamenities.com.ar>'
const EQUIPO_POR_DEFECTO = 'digitalamenitiessas@gmail.com'

export interface Adjunto {
  nombre: string
  /** El archivo en base64, sin el prefijo `data:`. */
  base64: string
}

export interface MailSaliente {
  para: string[]
  asunto: string
  html: string
  texto: string
  adjuntos?: Adjunto[]
}

export type ResultadoEnvio =
  | { ok: true; id: string; redirigidoA: string | null }
  | { ok: false; error: string; redirigidoA: string | null }

export class MailNoConfigurado extends Error {}

const env = (nombre: string) => process.env[nombre]?.trim() || undefined

export function mailConfigurado(): boolean {
  return !!env('RESEND_API_KEY')
}

export async function enviarMail(mail: MailSaliente): Promise<ResultadoEnvio> {
  const clave = env('RESEND_API_KEY')
  if (!clave) throw new MailNoConfigurado('Falta RESEND_API_KEY en el servidor.')

  const redirigir = env('MAIL_REDIRIGIR_A') ?? null
  const responderA = env('MAIL_RESPONDER_A') ?? EQUIPO_POR_DEFECTO
  // `MAIL_COPIA_A=` vacía a propósito apaga la copia: por eso se distingue
  // «no está» (usa la del equipo) de «está vacía» (sin copia).
  const copia =
    process.env.MAIL_COPIA_A === undefined
      ? responderA
      : process.env.MAIL_COPIA_A.trim() || null

  const cuerpo = {
    from: env('MAIL_FROM') ?? FROM_POR_DEFECTO,
    to: redirigir ? [redirigir] : mail.para,
    reply_to: responderA,
    ...(copia && !redirigir ? { bcc: [copia] } : {}),
    subject: redirigir ? `[PRUEBA → ${mail.para.join(', ')}] ${mail.asunto}` : mail.asunto,
    html: mail.html,
    text: mail.texto,
    ...(mail.adjuntos?.length
      ? {
          attachments: mail.adjuntos.map((a) => ({
            filename: a.nombre,
            content: a.base64,
            // Sin esto Resend lo manda como octet-stream y algunos
            // clientes de mail lo muestran como «archivo» en vez de PDF.
            ...(a.nombre.toLowerCase().endsWith('.pdf')
              ? { content_type: 'application/pdf' }
              : {}),
          })),
        }
      : {}),
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${clave}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20_000),
    })
    const datos = (await res.json().catch(() => ({}))) as {
      id?: string
      message?: string
      name?: string
    }
    if (!res.ok || !datos.id) {
      return {
        ok: false,
        error: datos.message ?? `Resend respondió ${res.status}`,
        redirigidoA: redirigir,
      }
    }
    return { ok: true, id: datos.id, redirigidoA: redirigir }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      redirigidoA: redirigir,
    }
  }
}
