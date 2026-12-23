'use client'

import * as React from 'react'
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
import { useStore } from '@/lib/store'
import { TelefonoInput } from '@/components/shared/telefono-input'
import { PAIS_POR_DEFECTO, normalizarTelefono } from '@/lib/telefono'
import type { Client } from '@/lib/types'
import { mailsValidos } from '@/lib/mail/direcciones'

export function EditClientDialog({
  client,
  open,
  onOpenChange,
}: {
  client: Client
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { updateClient } = useStore()
  const [name, setName] = React.useState(client.name)
  const [contactPerson, setContactPerson] = React.useState(client.contactPerson)
  const [phone, setPhone] = React.useState(client.phone)
  // El país arranca en Argentina siempre: lo guardado ya es internacional y
  // la normalización lo reconoce igual, así que el selector sólo importa
  // cuando se está escribiendo un número nuevo del exterior.
  const [pais, setPais] = React.useState(PAIS_POR_DEFECTO)
  const [email, setEmail] = React.useState(client.email)
  const [notes, setNotes] = React.useState(client.notes)
  const [saving, setSaving] = React.useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      toast.error('El nombre o razón social es obligatorio')
      return
    }
    const tel = normalizarTelefono(phone, pais)
    if (!tel) {
      toast.error(
        phone.trim()
          ? 'Revisá el teléfono: no se pudo interpretar'
          : 'El teléfono es obligatorio',
      )
      return
    }
    // Vacío está bien; mal escrito no, porque es adonde salen los recibos.
    if (email.trim() && !mailsValidos(email)) {
      toast.error('Revisá el correo: está mal escrito', {
        description: 'Para varias direcciones, separalas con coma.',
      })
      return
    }
    if (saving) return
    setSaving(true)
    const ok = await updateClient(client.id, {
      name: name.trim(),
      contactPerson: contactPerson.trim(),
      phone: tel,
      email: email.trim(),
      notes: notes.trim(),
    })
    setSaving(false)
    if (!ok) return // el store ya explicó el error con un toast rojo
    toast.success('Cliente actualizado')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar cliente</DialogTitle>
          <DialogDescription>Actualizá los datos de contacto.</DialogDescription>
        </DialogHeader>
        <form id="ec-form" onSubmit={handleSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="ec-name">Nombre o razón social</FieldLabel>
              <Input
                id="ec-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ec-contact">Persona de contacto</FieldLabel>
              <Input
                id="ec-contact"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ec-phone">Teléfono (WhatsApp)</FieldLabel>
              <TelefonoInput
                id="ec-phone"
                value={phone}
                onValueChange={setPhone}
                pais={pais}
                onPaisChange={setPais}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ec-email">Correo</FieldLabel>
              <Input
                id="ec-email"
                type="email"
                multiple
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ec-notes">Notas</FieldLabel>
              <Textarea
                id="ec-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
            </Field>
          </FieldGroup>
        </form>
        {/* El footer va FUERA del <form> para que sea hijo directo del
            DialogContent y quede clavado abajo del marco, arriba del
            teclado. El submit se mantiene con el par id/form del botón. */}
        <DialogFooter className="mt-6">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="ec-form" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
