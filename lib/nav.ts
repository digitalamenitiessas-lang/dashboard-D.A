import {
  Bell,
  ClipboardList,
  FileText,
  Globe,
  FolderKanban,
  Landmark,
  LayoutDashboard,
  Megaphone,
  Receipt,
  SquareKanban,
  StickyNote,
  Ticket,
  Truck,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  /**
   * Fuera del menú y de los resúmenes porque hoy no se usa. La página y los
   * datos siguen ahí (se entra por la URL): volver a mostrarla es borrar
   * esta marca.
   */
  oculto?: boolean
}

export const navItems: NavItem[] = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  // Segundo a propósito: es lo que cada uno abre todos los días para ver en
  // qué está y qué se le viene. Los avisos de tareas también apuntan acá.
  { label: 'Tablero', href: '/tablero', icon: SquareKanban },
  { label: 'Proyectos', href: '/proyectos', icon: FolderKanban },
  // Clientes tiene sección propia Y sigue existiendo como pestaña de
  // Proyectos: son dos preguntas distintas. Acá se entra a un cliente para
  // ver su ficha, su servicio y sus facturas; allá se ve cómo viene cada
  // proyecto, agrupado por cliente. Los números de las dos salen de
  // `enriquecerClientes()`, así que no pueden discrepar.
  { label: 'Clientes', href: '/clientes', icon: Users },
  { label: 'Cobros', href: '/cobros', icon: Wallet },
  // Va entre Cobros y Caja: es la herramienta comercial, y lo que sale de
  // acá es lo que despues aparece en Cobros si el cliente acepta.
  { label: 'Propuestas', href: '/propuestas', icon: FileText, oculto: true },
  { label: 'Caja', href: '/caja', icon: Landmark },
  { label: 'Gastos', href: '/gastos', icon: Receipt },
  // Espejo de Clientes, del lado de lo que sale. Los pagos no viven acá:
  // son movimientos de Caja, para que el saldo de cada cuenta siga
  // saliendo de un solo lugar.
  { label: 'Proveedores', href: '/proveedores', icon: Truck, oculto: true },
  { label: 'Mantenimientos', href: '/mantenimientos', icon: Wrench },
  { label: 'Tickets', href: '/tickets', icon: Ticket, oculto: true },
  // Instagram: el ritmo de la semana, las ideas y los números (paso 42).
  // Va al lado de Web: las dos son la cara de afuera de la empresa.
  { label: 'Contenido', href: '/contenido', icon: Megaphone },
  // Visitas de digitalamenities.com.ar (paso 29).
  { label: 'Web', href: '/web', icon: Globe },
  // La libreta de una visita a un cliente: guía de preguntas, hallazgos y
  // pendientes (paso 44).
  { label: 'Relevamientos', href: '/relevamiento', icon: ClipboardList },
  { label: 'Notas e ideas', href: '/notas', icon: StickyNote, oculto: true },
  { label: 'Alertas', href: '/alertas', icon: Bell },
]

/** Si la sección de `href` se muestra (ver `NavItem.oculto`). */
export function seccionVisible(href: string): boolean {
  return !navItems.find((i) => i.href === href)?.oculto
}
