'use client'

import * as React from 'react'
import { Mail } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { mailsValidos } from '@/lib/mail/direcciones'
import { descripcionEnvio, mandarMensajePorMail } from '@/lib/mail/cliente'
import type { Client } from '@/lib/types'

/**
 * El primo por mail del botón de WhatsApp: abre el mensaje ya escrito (el
 * mismo texto de `lib/mensajes.ts`), la persona lo lee, lo edita si quiere,
 * y recién ahí lo manda. Nada sale sin ese par de ojos, por lo mismo que
 * el de WhatsApp: puede traer montos, y un reclamo con un monto equivocado
 * a un cliente cuesta caro.
 *
 * Igual que el de WhatsApp, si el cliente no tiene un mail válido el botón
 * no se muestra: que falte manda a cargarlo en la ficha.
 */
export function MensajeMailButton({
  client,
  projectId,
  asunto,
  mensaje,
  label = 'Mail',
  tipo = 'recordatorio',
  className,
}: {
  client: Client
  projectId?: string | null
  asunto: string
  mensaje: string
  label?: string
  tipo?: 'recordatorio' | 'mensaje'
  className?: string
}) {
  const [open, setOpen] = React.useState(false)
  const [asuntoEditado, setAsunto] = React.useState(asunto)
  const [texto, setTexto] = React.useState('')
  const [mandando, setMandando] = React.useState(false)

  const para = mailsValidos(client.email)
  if (!para) return null

  function abrir() {
    setAsunto(asunto)
    // El texto de WhatsApp es un solo renglón. En un mail se lee mejor con
    // el saludo y la firma aparte.
    setTexto(`${mensaje}\n\nSaludos,\nDigital Amenities`)
    setOpen(true)
  }

  async function mandar() {
    if (mandando) return
    setMandando(true)
    const r = await mandarMensajePorMail({
      clientId: client.id,
      projectId: projectId ?? null,
      asunto: asuntoEditado.trim(),
      texto: texto.trim(),
      tipo,
    })
    setMandando(false)
    if (r.ok) {
      toast.success('Mail enviado', { description: descripcionEnvio(r) })
      setOpen(false)
    } else {
      toast.error('No se pudo mandar el mail', { description: r.error })
    }
  }

  const valido = asuntoEditado.trim().length >= 3 && texto.trim().length >= 10

  return (
    <>
      <Button size="sm" variant="outline" className={className} onClick={abrir}>
        <Mail data-icon="inline-start" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Mandar mail a {client.name}</DialogTitle>
            <DialogDescription>
              Va a {para.join(', ')}. Revisalo antes de mandarlo: sale tal cual.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="mm-asunto">Asunto</FieldLabel>
              <Input
                id="mm-asunto"
                value={asuntoEditado}
                onChange={(e) => setAsunto(e.target.value)}
                maxLength={200}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="mm-texto">Mensaje</FieldLabel>
              <Textarea
                id="mm-texto"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                rows={8}
                maxLength={5000}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void mandar()} disabled={mandando || !valido}>
              {mandando ? 'Mandando...' : 'Mandar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
