/**
 * Un .zip sin compresión (método «store»), para bajar varias imágenes de
 * una vez sin sumar una dependencia: los PNG ya vienen comprimidos, así que
 * comprimirlos de nuevo no ahorra nada.
 */

const TABLA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(datos: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < datos.length; i++) c = TABLA_CRC[(c ^ datos[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function armarZip(archivos: { nombre: string; datos: Uint8Array }[]): Blob {
  const enc = new TextEncoder()
  const partes: Uint8Array[] = []
  const central: Uint8Array[] = []
  let desplazamiento = 0

  // Fecha y hora en formato DOS: da igual cuál, pero tiene que ser válida.
  const ahora = new Date()
  const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1)
  const fecha = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate()

  for (const a of archivos) {
    const nombre = enc.encode(a.nombre)
    const crc = crc32(a.datos)
    const tam = a.datos.length

    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true) // versión necesaria
    local.setUint16(6, 0x0800, true) // nombres en UTF-8
    local.setUint16(8, 0, true) // store
    local.setUint16(10, hora, true)
    local.setUint16(12, fecha, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, tam, true)
    local.setUint32(22, tam, true)
    local.setUint16(26, nombre.length, true)
    local.setUint16(28, 0, true)
    partes.push(new Uint8Array(local.buffer), nombre, a.datos)

    const cab = new DataView(new ArrayBuffer(46))
    cab.setUint32(0, 0x02014b50, true)
    cab.setUint16(4, 20, true)
    cab.setUint16(6, 20, true)
    cab.setUint16(8, 0x0800, true)
    cab.setUint16(10, 0, true)
    cab.setUint16(12, hora, true)
    cab.setUint16(14, fecha, true)
    cab.setUint32(16, crc, true)
    cab.setUint32(20, tam, true)
    cab.setUint32(24, tam, true)
    cab.setUint16(28, nombre.length, true)
    cab.setUint32(42, desplazamiento, true)
    central.push(new Uint8Array(cab.buffer), nombre)

    desplazamiento += 30 + nombre.length + tam
  }

  const tamCentral = central.reduce((s, p) => s + p.length, 0)
  const fin = new DataView(new ArrayBuffer(22))
  fin.setUint32(0, 0x06054b50, true)
  fin.setUint16(8, archivos.length, true)
  fin.setUint16(10, archivos.length, true)
  fin.setUint32(12, tamCentral, true)
  fin.setUint32(16, desplazamiento, true)

  return new Blob([...partes, ...central, new Uint8Array(fin.buffer)] as BlobPart[], {
    type: 'application/zip',
  })
}
