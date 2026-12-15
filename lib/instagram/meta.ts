/**
 * La conexión con Instagram a través de la app de Meta «Digital Amenities
 * Dashboard».
 *
 * Meta ya no ofrece el «inicio de sesión de Instagram» en apps nuevas, así
 * que va por Facebook Login for Business con una configuración
 * («API de Instagram (inicio de sesión unificado)», `config_id`):
 *
 *   1. /api/instagram/conectar  manda al diálogo de Meta con el config_id.
 *   2. /api/instagram/callback  cambia el `code` por un token de usuario del
 *      sistema de integración (no vence: no hay canje de larga duración ni
 *      renovación), lo mira con `debug_token`, busca la cuenta en
 *      `/me/assigned_instagram_accounts` y guarda todo con el token cifrado.
 *   3. /api/contenido/publicar  publica en graph.facebook.com/{ig-user-id}
 *      con ese mismo token. Las imágenes las viene a buscar Meta a
 *      /api/instagram/imagen/<firma>.jpg, que no pide sesión pero sí firma.
 *
 * Variables del servidor (.env.local):
 *   META_APP_SECRET        La clave secreta de la app. Obligatoria.
 *   META_APP_ID            Opcional: por defecto, la de la app de DA.
 *   META_LOGIN_CONFIG_ID   Opcional: por defecto, la configuración de DA.
 *   URL_PUBLICA            Opcional: por defecto, https://admin.digitalamenities.com.ar
 */

import 'server-only'

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const GRAPH = 'https://graph.facebook.com/v23.0'

export function configMeta() {
  const appId = process.env.META_APP_ID || '1208111375223007'
  const configId = process.env.META_LOGIN_CONFIG_ID || '29407188285603957'
  const secreto = process.env.META_APP_SECRET || ''
  const base = (process.env.URL_PUBLICA || 'https://admin.digitalamenities.com.ar').replace(/\/$/, '')
  return {
    appId,
    configId,
    secreto,
    base,
    redirectUri: `${base}/api/instagram/callback`,
    lista: !!secreto,
  }
}

/* ------------------------------------------------------------------ */
/* Claves que salen del secreto de la app                              */
/* ------------------------------------------------------------------ */

const clave = (uso: string) => {
  const { secreto } = configMeta()
  if (!secreto) throw new ErrorMeta('Falta META_APP_SECRET en el servidor.')
  return createHash('sha256').update(`${uso}:${secreto}`).digest()
}

/** AES-256-GCM: «iv.tag.datos» en base64url. */
export function cifrar(texto: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', clave('instagram-token'), iv)
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), datos].map((b) => b.toString('base64url')).join('.')
}

export function descifrar(cifrado: string): string {
  const [iv, tag, datos] = cifrado.split('.').map((p) => Buffer.from(p, 'base64url'))
  const d = createDecipheriv('aes-256-gcm', clave('instagram-token'), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(datos), d.final()]).toString('utf8')
}

/**
 * Firma corta para lo que va en una URL pública: `<datos>.<firma>`.
 * Los datos llevan su vencimiento (`exp`, en segundos).
 */
export function firmar(datos: object): string {
  const cuerpo = Buffer.from(JSON.stringify(datos)).toString('base64url')
  const firma = createHmac('sha256', clave('instagram-imagen')).update(cuerpo).digest('base64url')
  return `${cuerpo}.${firma}`
}

export function verificar<T extends { exp: number }>(firmado: string): T | null {
  const [cuerpo, firma] = firmado.split('.')
  if (!cuerpo || !firma) return null
  const esperada = createHmac('sha256', clave('instagram-imagen')).update(cuerpo).digest()
  const recibida = Buffer.from(firma, 'base64url')
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null
  try {
    const datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')) as T
    return typeof datos.exp === 'number' && datos.exp * 1000 > Date.now() ? datos : null
  } catch {
    return null
  }
}

/* ------------------------------------------------------------------ */
/* Graph API                                                           */
/* ------------------------------------------------------------------ */

export class ErrorMeta extends Error {}

/** El mensaje de error de Meta, en algo que se pueda mostrar. */
function mensajeDe(json: unknown, status: number): string {
  const e = (json as { error?: { message?: string; error_user_msg?: string; code?: number } })?.error
  if (!e) return `Meta respondió ${status}.`
  if (e.code === 190) return 'El permiso de Instagram ya no vale. Volvé a conectar la cuenta.'
  if (e.code === 9 || e.code === 4) return 'Instagram frenó por demasiados pedidos. Probá en un rato.'
  return e.error_user_msg || e.message || `Meta respondió ${status}.`
}

export async function graph<T>(
  ruta: string,
  params: Record<string, string>,
  metodo: 'GET' | 'POST' = 'GET',
): Promise<T> {
  const url = new URL(ruta.startsWith('http') ? ruta : `${GRAPH}${ruta}`)
  const cuerpo = new URLSearchParams(params)
  let res: Response
  try {
    res =
      metodo === 'GET'
        ? await fetch(`${url}${url.search ? '&' : '?'}${cuerpo}`, { cache: 'no-store' })
        : await fetch(url, { method: 'POST', body: cuerpo, cache: 'no-store' })
  } catch (e) {
    throw new ErrorMeta(`No se pudo hablar con Meta: ${e instanceof Error ? e.message : String(e)}`)
  }
  const json = await res.json().catch(() => null)
  if (!res.ok || !json || (json as { error?: unknown }).error) {
    console.error('[instagram] graph', metodo, ruta, res.status, JSON.stringify(json)?.slice(0, 500))
    throw new ErrorMeta(mensajeDe(json, res.status))
  }
  return json as T
}

/* ------------------------------------------------------------------ */
/* Conectar                                                            */
/* ------------------------------------------------------------------ */

export function urlDialogo(state: string): string {
  const { appId, configId, redirectUri } = configMeta()
  const q = new URLSearchParams({
    client_id: appId,
    config_id: configId,
    redirect_uri: redirectUri,
    response_type: 'code',
    override_default_response_type: 'true',
    state,
  })
  return `https://www.facebook.com/v23.0/dialog/oauth?${q}`
}

export interface Conexion {
  igUserId: string
  usuario: string
  token: string
  venceAt: string | null
  permisos: string[]
}

/** El `code` del diálogo → token, permisos y la cuenta de Instagram. */
export async function conectar(code: string): Promise<Conexion> {
  const { appId, secreto, redirectUri } = configMeta()
  const { access_token: token } = await graph<{ access_token: string }>('/oauth/access_token', {
    client_id: appId,
    client_secret: secreto,
    redirect_uri: redirectUri,
    code,
  })

  const { data: info } = await graph<{
    data: { is_valid?: boolean; expires_at?: number; scopes?: string[] }
  }>('/debug_token', { input_token: token, access_token: `${appId}|${secreto}` })
  const permisos = info.scopes ?? []
  if (!permisos.includes('instagram_content_publish')) {
    throw new ErrorMeta(
      'La conexión no tiene permiso para publicar (instagram_content_publish). Revisá la configuración de inicio de sesión de la app.',
    )
  }

  const { data: cuentas } = await graph<{ data: { id: string; username?: string }[] }>(
    '/me/assigned_instagram_accounts',
    { fields: 'id,username', limit: '25', access_token: token },
  )
  if (!cuentas?.length) {
    throw new ErrorMeta('No se compartió ninguna cuenta de Instagram al conectar. Volvé a intentarlo y elegí @digital.amenities.')
  }
  const cuenta = cuentas.find((c) => c.username === 'digital.amenities') ?? cuentas[0]

  return {
    igUserId: cuenta.id,
    usuario: cuenta.username ?? cuenta.id,
    token,
    venceAt: info.expires_at ? new Date(info.expires_at * 1000).toISOString() : null,
    permisos,
  }
}

/* ------------------------------------------------------------------ */
/* Publicar                                                            */
/* ------------------------------------------------------------------ */

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Espera a que Meta termine de procesar el contenedor (las imágenes tardan segundos). */
async function listo(id: string, token: string) {
  for (let intento = 0; intento < 20; intento++) {
    const { status_code } = await graph<{ status_code?: string }>(`/${id}`, {
      fields: 'status_code',
      access_token: token,
    })
    if (status_code === 'FINISHED' || status_code === 'PUBLISHED') return
    if (status_code === 'ERROR' || status_code === 'EXPIRED') {
      throw new ErrorMeta('Instagram no pudo procesar una de las imágenes.')
    }
    await esperar(1500)
  }
  throw new ErrorMeta('Instagram tardó demasiado en procesar las imágenes. Probá de nuevo en un rato.')
}

/**
 * Publica una imagen sola o un carrusel (de 2 a 10). Devuelve el id del
 * post y su link.
 */
export async function publicar({
  igUserId,
  token,
  imagenes,
  texto,
}: {
  igUserId: string
  token: string
  imagenes: string[]
  texto: string
}): Promise<{ mediaId: string; permalink: string | null }> {
  if (imagenes.length < 1 || imagenes.length > 10) {
    throw new ErrorMeta('Instagram publica de 1 a 10 imágenes por post.')
  }
  let contenedor: string
  if (imagenes.length === 1) {
    ;({ id: contenedor } = await graph<{ id: string }>(
      `/${igUserId}/media`,
      { image_url: imagenes[0], caption: texto, access_token: token },
      'POST',
    ))
  } else {
    const hijos: string[] = []
    for (const url of imagenes) {
      const { id } = await graph<{ id: string }>(
        `/${igUserId}/media`,
        { image_url: url, is_carousel_item: 'true', access_token: token },
        'POST',
      )
      hijos.push(id)
    }
    for (const id of hijos) await listo(id, token)
    ;({ id: contenedor } = await graph<{ id: string }>(
      `/${igUserId}/media`,
      { media_type: 'CAROUSEL', children: hijos.join(','), caption: texto, access_token: token },
      'POST',
    ))
  }
  await listo(contenedor, token)

  const { id: mediaId } = await graph<{ id: string }>(
    `/${igUserId}/media_publish`,
    { creation_id: contenedor, access_token: token },
    'POST',
  )
  const permalink = await graph<{ permalink?: string }>(`/${mediaId}`, {
    fields: 'permalink',
    access_token: token,
  })
    .then((r) => r.permalink ?? null)
    .catch(() => null)
  return { mediaId, permalink }
}
