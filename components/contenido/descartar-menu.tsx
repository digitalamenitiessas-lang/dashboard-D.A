'use client'

import * as React from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useStore } from '@/lib/store'
import { MOTIVOS_DESCARTE, type Pieza } from '@/lib/contenido/datos'

/**
 * Descartar en un toque, con el motivo. La IA lee los motivos de lo
 * descartado para no volver a proponer lo mismo.
 */
export function DescartarMenu({
  pieza,
  size = 'sm',
  onDescartada,
}: {
  pieza: Pieza
  size?: 'sm' | 'xs'
  onDescartada?: () => void
}) {
  const { guardarPieza } = useStore()

  async function descartar(motivo: (typeof MOTIVOS_DESCARTE)[number]['value']) {
    const ok = await guardarPieza({ estado: 'descartada', motivoDescarte: motivo }, pieza.id)
    if (!ok) return
    toast.success('Descartada', { description: pieza.titulo })
    onDescartada?.()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button size={size} variant="ghost" className="text-muted-foreground" />}
      >
        <X data-icon="inline-start" />
        Descartar
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>¿Qué no va?</DropdownMenuLabel>
          {MOTIVOS_DESCARTE.map((m) => (
            <DropdownMenuItem key={m.value} onClick={() => void descartar(m.value)}>
              {m.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
