'use client'

import * as React from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { LogOut, MessageCircle, MessageSquarePlus, Printer } from 'lucide-react'

import { Asistente, olvidarCharla } from '@/components/relevamiento/asistente'
import { AvisoLector, BotonConformidad } from '@/components/relevamiento/conformidad'
import { FormularioObservacion, ObservacionesLector, separarObservaciones } from '@/components/relevamiento/observaciones'
import { Presentacion } from '@/components/relevamiento/presentacion'
import { Button } from '@/components/ui/button'
import type { Conformidad, Observacion } from '@/lib/relevamiento/compartido'
import type { Bloque } from '@/lib/relevamiento/informes'
import { createClient } from '@/lib/supabase/client'

const sinCambios = () => () => {}
const SUGERENCIAS = [
  '¿Qué hay que hacer antes del cierre de enero?',
  'Explicame el circuito de un descuento en palabras simples.',
  '¿Qué necesitan de nosotros para avanzar?',
  '¿Qué está confirmado y qué falta confirmar?',
]

export function InformeCompartido({
  usuario,
  nombre,
  cliente,
  bloques,
  observaciones,
  conformidades,
}: {
  usuario: string
  nombre: string
  cliente: string
  bloques: Bloque[]
  /** null si no se pudieron leer: se oculta la parte de observaciones. */
  observaciones: Observacion[] | null
  conformidades: Conformidad[] | null
}) {
  const router = useRouter()
  // El portal necesita `document`, que en el servidor no existe.
  const enNavegador = React.useSyncExternalStore(sinCambios, () => true, () => false)
  const [obs, setObs] = React.useState(observaciones)
  const [conf, setConf] = React.useState(conformidades)
  const cambiarConf = (nuevas: Conformidad[]) =>
    setConf((antes) => antes && antes.map((c) => nuevas.find((n) => n.bloque === c.bloque) ?? c))
  const conformidadDe = (clave: string) => {
    const c = conf?.find((x) => x.bloque === clave)
    return c ? <BotonConformidad c={c} onCambio={cambiarConf} /> : null
  }
  /** Escribiendo una observación en el chat, sin pasar por la IA. */
  const [anotando, setAnotando] = React.useState(false)

  const salir = async () => {
    olvidarCharla(usuario)
    await createClient().auth.signOut()
    router.replace('/login')
    router.refresh()
  }
  const imprimir = () => {
    const antes = document.title
    document.title = [cliente, nombre].filter(Boolean).join(' - ')
    window.print()
    document.title = antes
  }

  if (!bloques.length) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
        <p>El informe no está disponible en este momento. Consultá a Digital Amenities.</p>
        <Button variant="outline" onClick={() => void salir()}>
          <LogOut /> Salir
        </Button>
      </main>
    )
  }
  if (!enNavegador) return <p className="p-6 text-sm text-muted-foreground">Cargando el informe…</p>

  const boton = 'flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 hover:bg-white/15 sm:px-3'
  return createPortal(
    <Presentacion
      nombre={nombre}
      bloques={bloques}
      arriba={
        <AvisoLector
          total={bloques.length}
          conformes={conf && bloques.filter((b) => conf.some((c) => c.bloque === b.clave && c.vigente)).length}
        />
      }
      debajo={
        obs
          ? (b) => (
              <ObservacionesLector bloque={b} lista={obs.filter((o) => o.bloque === b.clave)} onCambio={setObs} junto={conformidadDe(b.clave)} />
            )
          : undefined
      }
      acciones={
        <>
          <Asistente
            charla={usuario}
            ruta="/api/informe/asistente"
            titulo="Preguntas sobre el informe"
            descripcion="Responde con inteligencia artificial y solo con lo que dice este informe. También podés dictarle una observación."
            sugerencias={SUGERENCIAS}
            separar={(t, cambiar) => {
              const r = separarObservaciones(t, cambiar, bloques, setObs)
              return obs ? r : { ...r, extra: null }
            }}
            pie={
              !obs ? null : anotando ? (
                <div className="max-h-[60%] shrink-0 overflow-y-auto border-t bg-[#fff8e6] p-4">
                  <FormularioObservacion
                    bloques={bloques}
                    onCancelar={() => setAnotando(false)}
                    onEnviada={(_, nuevas) => {
                      setAnotando(false)
                      if (nuevas) setObs(nuevas)
                    }}
                  />
                </div>
              ) : (
                <div className="px-4 py-2">
                  <Button variant="outline" size="sm" onClick={() => setAnotando(true)}>
                    <MessageSquarePlus /> Dejar una observación
                  </Button>
                </div>
              )
            }
            boton={(abrir) => (
              <button type="button" className={boton} onClick={abrir} aria-label="Preguntar">
                <MessageCircle className="size-4" /> <span className="hidden sm:inline">Preguntar</span>
              </button>
            )}
          />
          <button type="button" className={boton} onClick={imprimir} aria-label="Guardar en PDF">
            <Printer className="size-4" /> <span className="hidden sm:inline">PDF</span>
          </button>
          <button type="button" className={boton} onClick={() => void salir()} aria-label="Cerrar sesión">
            <LogOut className="size-4" /> <span className="hidden sm:inline">Salir</span>
          </button>
        </>
      }
    />,
    document.body,
  )
}
