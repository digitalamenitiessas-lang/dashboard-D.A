'use client'

import * as React from 'react'
import { Mail } from 'lucide-react'
import { toast } from 'sonner'

import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import type { CobroDelRecibo } from '@/components/cobros/recibo-button'
import { mailsValidos } from '@/lib/mail/direcciones'
import { descripcionEnvio, mandarReciboPorMail } from '@/lib/mail/cliente'
import type { Client } from '@/lib/types'

/**
 * «¿Le mandamos el recibo por mail?», adentro de los diálogos que registran
 * un cobro.
 *
 * No es automático a ciegas ni un paso aparte: la casilla viene prendida si
 * el cliente tiene mail, y muestra a qué dirección va. Quien registra el
 * cobro ve el destino antes de tocar «Registrar», y si no quiere mandarlo
 * la apaga.
 *
 * Si el cliente no tiene mail, se lo puede cargar acá mismo: queda en su
 * ficha y desde el próximo cobro la casilla ya viene prendida. Ninguno de
 * los dos casos frena el registro del cobro: el mail sale DESPUÉS de que el
 * cobro quedó guardado, y si falla, el cobro sigue ahí.
 */

export interface EnvioRecibo {
  cliente: Client | null
  tieneMail: boolean
  mandar: boolean
  setMandar: (v: boolean) => void
  mailNuevo: string
  setMailNuevo: (v: string) => void
  /** false = escribieron un mail mal formado: el diálogo no deja guardar. */
  nuevoValido: boolean
  /** Si al guardar va a salir un mail. */
  vaAMandar: boolean
}

export function useEnvioRecibo(cliente: Client | null): EnvioRecibo {
  const tieneMail = !!mailsValidos(cliente?.email)
  const [mandar, setMandar] = React.useState(true)
  const [mailNuevo, setMailNuevo] = React.useState('')

  // Otro proyecto, otro cliente: vuelve a arrancar prendida y sin texto.
  React.useEffect(() => {
    setMandar(true)
    setMailNuevo('')
  }, [cliente?.id])

  const escrito = mailNuevo.trim()
  const nuevoValido = tieneMail || escrito === '' || !!mailsValidos(escrito)
  const vaAMandar =
    !!cliente && mandar && (tieneMail || (escrito !== '' && nuevoValido))

  return {
    cliente,
    tieneMail,
    mandar,
    setMandar,
    mailNuevo,
    setMailNuevo,
    nuevoValido,
    vaAMandar,
  }
}

export function EnvioReciboField({
  envio,
  sinClienteTexto = 'Este proyecto no tiene cliente vinculado: el recibo no se puede mandar por mail.',
}: {
  envio: EnvioRecibo
  sinClienteTexto?: string
}) {
  const { cliente, tieneMail, mandar, setMandar, mailNuevo, setMailNuevo, nuevoValido } =
    envio

  if (!cliente) {
    return (
      <p className="flex items-start gap-2 text-xs text-muted-foreground text-pretty">
        <Mail className="mt-0.5 size-3.5 shrink-0" />
        {sinClienteTexto}
      </p>
    )
  }

  if (tieneMail) {
    return (
      <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <Switch checked={mandar} onCheckedChange={setMandar} className="mt-0.5" />
        <span className="min-w-0 text-sm">
          Mandar el recibo por mail
          <span className="block truncate text-xs text-muted-foreground">
            a {cliente.email}
          </span>
        </span>
      </label>
    )
  }

  return (
    <Field>
      <FieldLabel htmlFor="envio-recibo-mail">
        Mail de {cliente.name} para mandarle el recibo (opcional)
      </FieldLabel>
      <Input
        id="envio-recibo-mail"
        type="email"
        inputMode="email"
        autoComplete="off"
        value={mailNuevo}
        onChange={(e) => setMailNuevo(e.target.value)}
        placeholder="administracion@cliente.com"
        aria-invalid={!nuevoValido}
      />
      <p
        className={
          nuevoValido
            ? 'text-xs text-muted-foreground text-pretty'
            : 'text-xs text-destructive text-pretty'
        }
      >
        {nuevoValido
          ? 'No tiene mail cargado. Si lo escribís, queda guardado en su ficha y le mandamos el recibo.'
          : 'Ese mail está mal escrito. Corregilo o dejalo vacío.'}
      </p>
    </Field>
  )
}

/**
 * Después de guardar el cobro: guarda el mail nuevo (si lo escribieron) y
 * manda el recibo. Todo con toasts propios; no devuelve nada porque el
 * diálogo ya cerró y el cobro ya está registrado pase lo que pase acá.
 */
export async function despacharRecibo(
  envio: EnvioRecibo,
  cobro: CobroDelRecibo,
  updateClient: (id: string, patch: Partial<Client>) => Promise<boolean>,
): Promise<void> {
  const { cliente } = envio
  if (!envio.vaAMandar || !cliente) return

  if (!envio.tieneMail) {
    const ok = await updateClient(cliente.id, { email: envio.mailNuevo.trim() })
    if (!ok) return // el store ya explicó el error
  }

  const aviso = toast.loading('Mandando el recibo por mail...')
  const r = await mandarReciboPorMail(cobro)
  if (r.ok) {
    toast.success('Recibo enviado por mail', {
      id: aviso,
      description: descripcionEnvio(r),
    })
  } else {
    toast.error('El cobro quedó registrado, pero el recibo no salió', {
      id: aviso,
      description: `${r.error} Podés reintentar desde Cobros.`,
      duration: 12_000,
    })
  }
}
