/**
 * Las direcciones de mail de un cliente.
 *
 * `clients.email` es un solo campo de texto, y en la práctica a veces hay
 * que mandarle a dos personas (el dueño y quien administra). Se acepta una
 * lista separada por comas, punto y coma o espacios, y se valida cada una.
 *
 * Lo usan las dos puntas: la pantalla, para avisar antes de guardar que una
 * dirección está mal escrita, y el servidor, que no confía en la pantalla.
 */

const PATRON = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/

/** Las direcciones que hay en el texto, en minúsculas y sin repetir. */
export function separarMails(texto: string | null | undefined): string[] {
  if (!texto) return []
  const vistas = new Set<string>()
  for (const parte of texto.split(/[\s,;]+/)) {
    const mail = parte.trim().toLowerCase()
    if (mail) vistas.add(mail)
  }
  return [...vistas]
}

export const mailValido = (mail: string) => PATRON.test(mail)

/**
 * Las direcciones válidas, o null si el texto está vacío o trae alguna mal
 * escrita. Una sola mal escrita invalida todo a propósito: mandarle a la
 * mitad de las personas sin avisar es peor que no mandar y pedir que se
 * corrija.
 */
export function mailsValidos(texto: string | null | undefined): string[] | null {
  const mails = separarMails(texto)
  if (mails.length === 0 || mails.length > 5) return null
  return mails.every(mailValido) ? mails : null
}
