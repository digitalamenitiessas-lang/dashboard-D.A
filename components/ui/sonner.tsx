"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      // La app es siempre oscura: sin esto, un iPhone en modo claro
      // mezclaba estilos claros con los colores oscuros de abajo.
      theme="dark"
      // Éxito en verde y error en rojo, para que se note de un vistazo.
      richColors
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          // Más claro que el fondo de la app (0.16) y con borde marcado:
          // con el color de los popovers el aviso casi no se distinguía.
          "--normal-bg": "oklch(0.26 0.012 265)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "oklch(0.98 0.003 265 / 22%)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast shadow-2xl shadow-black/60",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
