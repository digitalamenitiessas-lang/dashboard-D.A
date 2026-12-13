'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SimpleSelect } from '@/components/shared/simple-select'
import { useStore } from '@/lib/store'
import type { Miembro } from '@/lib/tablero'
import {
  FORMATOS,
  HERRAMIENTAS,
  TEMAS,
  diaIso,
  pantallasIniciales,
  tipoDe,
  RITMO,
  type Formato,
  type Pieza,
  type Tema,
} from '@/lib/contenido/datos'

function opcionesResponsable(miembros: Miembro[], yo: string | null) {
  return [
    { value: '', label: 'Sin responsable' },
    ...miembros.map((m) => ({
      value: m.userId,
      label: m.userId === yo ? `${m.nombre} (vos)` : m.nombre,
    })),
  ]
}

/** Avisa si la fecha no es un día del ritmo para ese tipo de pieza. */
function avisoDia(fecha: string, formato: Formato): string | null {
  if (!fecha) return null
  const tipo = tipoDe(formato)
  const dias = RITMO.filter((r) => r.tipo === tipo)
  if (dias.some((r) => r.dia === diaIso(fecha))) return null
  return `El ritmo pone ${tipo === 'historias' ? 'las historias' : 'el post'} ${dias
    .map((r) => `el ${r.label.toLowerCase()}`)
    .join(' y ')}. Se puede igual, pero no cuenta para la semana.`
}

/**
 * Una pieza nueva cargada a mano. Con fecha arranca en producción; sin
 * fecha queda como idea en el banco. Al crearla se abre para escribirla.
 */
export function NuevaPiezaDialog({
  open,
  onOpenChange,
  miembros,
  yo,
  inicial,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  miembros: Miembro[]
  yo: string | null
  inicial?: { fecha?: string; formato?: Formato }
}) {
  const router = useRouter()
  const { guardarPieza } = useStore()
  const [titulo, setTitulo] = React.useState('')
  const [formato, setFormato] = React.useState<Formato>('historias')
  const [tema, setTema] = React.useState<Tema>('problema')
  const [herramienta, setHerramienta] = React.useState('')
  const [fecha, setFecha] = React.useState('')
  const [responsableId, setResponsableId] = React.useState('')
  const [guardando, setGuardando] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setTitulo('')
    setFormato(inicial?.formato ?? 'historias')
    setTema('problema')
    setHerramienta('')
    setFecha(inicial?.fecha ?? '')
    setResponsableId(yo ?? '')
  }, [open, inicial?.fecha, inicial?.formato, yo])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (!titulo.trim()) {
      toast.error('Poné de qué se trata')
      return
    }
    if (guardando) return
    setGuardando(true)
    const pieza = await guardarPieza({
      titulo,
      formato,
      tema,
      herramienta: tema === 'amenities_gratis' && herramienta ? herramienta : null,
      fecha: fecha || null,
      responsableId: responsableId || null,
      estado: fecha ? 'en_produccion' : 'idea',
      pantallas: pantallasIniciales(formato),
      origen: 'manual',
    })
    setGuardando(false)
    if (!pieza) return
    onOpenChange(false)
    router.push(`/contenido/${pieza.id}`)
  }

  const aviso = avisoDia(fecha, formato)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nueva pieza</DialogTitle>
          <DialogDescription>
            Con fecha entra en producción; sin fecha queda en el banco de ideas.
          </DialogDescription>
        </DialogHeader>
        <form id="pieza-form" onSubmit={guardar}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="pieza-titulo">De qué se trata</FieldLabel>
              <Input
                id="pieza-titulo"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej: ¿Cuántos turnos perdés por WhatsApp?"
                autoFocus
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="pieza-formato">Formato</FieldLabel>
                <SimpleSelect
                  id="pieza-formato"
                  value={formato}
                  onValueChange={(v) => setFormato(v as Formato)}
                  options={FORMATOS.map((f) => ({ value: f.value, label: f.label }))}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="pieza-tema">Tema</FieldLabel>
                <SimpleSelect
                  id="pieza-tema"
                  value={tema}
                  onValueChange={(v) => setTema(v as Tema)}
                  options={TEMAS.map((t) => ({ value: t.value, label: t.label }))}
                />
              </Field>
            </div>
            {tema === 'amenities_gratis' ? (
              <Field>
                <FieldLabel htmlFor="pieza-herramienta">Herramienta</FieldLabel>
                <SimpleSelect
                  id="pieza-herramienta"
                  value={herramienta}
                  onValueChange={setHerramienta}
                  placeholder="Elegí una"
                  options={HERRAMIENTAS.map((h) => ({ value: h.slug, label: h.nombre }))}
                />
              </Field>
            ) : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="pieza-fecha">Día que sale</FieldLabel>
                <Input
                  id="pieza-fecha"
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                />
                {aviso ? <FieldDescription>{aviso}</FieldDescription> : null}
              </Field>
              <Field>
                <FieldLabel htmlFor="pieza-responsable">Quién la hace</FieldLabel>
                <SimpleSelect
                  id="pieza-responsable"
                  value={responsableId}
                  onValueChange={setResponsableId}
                  placeholder="Sin responsable"
                  options={opcionesResponsable(miembros, yo)}
                />
              </Field>
            </div>
          </FieldGroup>
        </form>
        <DialogFooter className="mt-6">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="pieza-form" disabled={guardando}>
            {guardando ? 'Creando…' : 'Crear y escribir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Aprobar una idea: se le pone día y responsable y pasa a producción.
 */
export function AprobarDialog({
  pieza,
  onOpenChange,
  miembros,
  yo,
  fechaSugerida,
}: {
  pieza: Pieza | null
  onOpenChange: (open: boolean) => void
  miembros: Miembro[]
  yo: string | null
  fechaSugerida?: string | null
}) {
  const { guardarPieza } = useStore()
  const [fecha, setFecha] = React.useState('')
  const [responsableId, setResponsableId] = React.useState('')
  const [guardando, setGuardando] = React.useState(false)

  React.useEffect(() => {
    if (!pieza) return
    setFecha(pieza.fecha ?? fechaSugerida ?? '')
    setResponsableId(pieza.responsableId ?? yo ?? '')
  }, [pieza, fechaSugerida, yo])

  async function aprobar(e: React.FormEvent) {
    e.preventDefault()
    if (!pieza || guardando) return
    if (!fecha) {
      toast.error('Elegí el día que sale')
      return
    }
    setGuardando(true)
    const ok = await guardarPieza(
      {
        estado: 'en_produccion',
        fecha,
        responsableId: responsableId || null,
        pantallas: pieza.pantallas.length ? pieza.pantallas : pantallasIniciales(pieza.formato),
      },
      pieza.id,
    )
    setGuardando(false)
    if (!ok) return
    toast.success('Aprobada: pasó a producción', { description: pieza.titulo })
    onOpenChange(false)
  }

  const aviso = pieza ? avisoDia(fecha, pieza.formato) : null

  return (
    <Dialog open={!!pieza} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Aprobar la idea</DialogTitle>
          <DialogDescription className="text-pretty">{pieza?.titulo}</DialogDescription>
        </DialogHeader>
        <form id="aprobar-form" onSubmit={aprobar}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="aprobar-fecha">Día que sale</FieldLabel>
              <Input
                id="aprobar-fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
              />
              {aviso ? <FieldDescription>{aviso}</FieldDescription> : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="aprobar-responsable">Quién la hace</FieldLabel>
              <SimpleSelect
                id="aprobar-responsable"
                value={responsableId}
                onValueChange={setResponsableId}
                placeholder="Sin responsable"
                options={opcionesResponsable(miembros, yo)}
              />
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter className="mt-6">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="aprobar-form" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Aprobar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
