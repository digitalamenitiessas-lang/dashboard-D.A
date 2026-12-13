'use client'

import { Clapperboard, GalleryHorizontal, Image as ImageIcon, Smartphone, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import {
  ESTADOS,
  FORMATOS,
  TEMAS,
  etiqueta,
  type EstadoPieza,
  type Formato,
  type Tema,
} from '@/lib/contenido/datos'

const estiloEstado: Record<EstadoPieza, string> = {
  idea: 'bg-muted text-muted-foreground border-border',
  en_produccion: 'bg-neon-blue/10 text-neon-blue border-neon-blue/25',
  lista: 'bg-neon-violet/12 text-neon-violet border-neon-violet/30',
  publicada: 'bg-neon-green/12 text-neon-green border-neon-green/30',
  descartada: 'bg-muted text-muted-foreground/70 border-border line-through',
}

export function EstadoChip({ estado, className }: { estado: EstadoPieza; className?: string }) {
  return (
    <Badge variant="outline" className={cn('font-medium', estiloEstado[estado], className)}>
      {etiqueta(ESTADOS, estado)}
    </Badge>
  )
}

export const ICONO_FORMATO: Record<Formato, LucideIcon> = {
  historias: Smartphone,
  carrusel: GalleryHorizontal,
  reel: Clapperboard,
  imagen: ImageIcon,
}

export function FormatoChip({ formato }: { formato: Formato }) {
  const Icono = ICONO_FORMATO[formato]
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
      <Icono className="size-3" />
      {etiqueta(FORMATOS, formato)}
    </span>
  )
}

export function TemaChip({ tema }: { tema: Tema }) {
  return (
    <span className="inline-flex items-center rounded-md bg-neon-violet/10 px-1.5 py-0.5 text-[11px] font-medium text-neon-violet">
      {etiqueta(TEMAS, tema)}
    </span>
  )
}
