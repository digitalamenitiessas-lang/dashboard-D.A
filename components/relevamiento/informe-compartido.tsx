'use client'

import * as React from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { LogOut, Printer } from 'lucide-react'

import { Presentacion } from '@/components/relevamiento/presentacion'
import { Button } from '@/components/ui/button'
import type { Items } from '@/lib/relevamiento/datos'
import { bloquesDe } from '@/lib/relevamiento/informes'
import { createClient } from '@/lib/supabase/client'

const sinCambios = () => () => {}

export function InformeCompartido({
  nombre,
  cliente,
  items,
}: {
  nombre: string
  cliente: string
  items: Items
}) {
  const router = useRouter()
  // El portal necesita `document`, que en el servidor no existe.
  const enNavegador = React.useSyncExternalStore(sinCambios, () => true, () => false)
  const bloques = React.useMemo(() => {
    const id = Object.keys(items)[0]?.split(':')[1]
    return id ? bloquesDe(items, id) : []
  }, [items])

  const salir = async () => {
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

  const boton = 'flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-white/15'
  return createPortal(
    <Presentacion
      nombre={nombre}
      bloques={bloques}
      acciones={
        <>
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
