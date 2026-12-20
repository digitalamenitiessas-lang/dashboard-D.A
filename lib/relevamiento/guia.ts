/**
 * La guía de un relevamiento: qué preguntar, en qué orden, y qué registros
 * se van armando mientras tanto (personas, pasos del proceso, archivos,
 * hallazgos y pendientes).
 *
 * Es contenido, no lógica: sumar una pregunta es agregar un renglón acá. Lo
 * único que NO se puede tocar es el `id` de una pregunta ya usada, porque es
 * la clave con la que se guarda su respuesta (`p:<id>` en
 * `relevamiento_items`, ver `supabase/44_relevamientos.sql`).
 *
 * La plantilla está pensada para un proceso de liquidación con descuentos
 * por planilla (código de descuento), pero el esqueleto —encuadre, proceso,
 * incidente, sistema, datos, controles, personas, solución— sirve para
 * relevar casi cualquier sistema que ya existe y falla.
 */

export interface Pregunta {
  id: string
  texto: string
  /** Qué pedir, o por qué importa. Se muestra chico debajo. */
  pista?: string
  /** Sin esto no se puede diseñar la solución: no irse sin la respuesta. */
  clave?: boolean
}

export interface Seccion {
  id: string
  titulo: string
  objetivo: string
  preguntas: Pregunta[]
}

export const SECCIONES: Seccion[] = [
  {
    id: 'encuadre',
    titulo: 'Encuadre',
    objetivo:
      'Antes de abrir una pantalla: para qué estamos, quién decide y con qué reglas trabajamos.',
    preguntas: [
      {
        id: 'enc-alcance',
        texto: '¿Qué esperan exactamente de esta visita y de la auditoría?',
        pista:
          'Diagnóstico solo, o diagnóstico + propuesta de solución. Que lo diga el que contrata, con sus palabras.',
        clave: true,
      },
      {
        id: 'enc-decide',
        texto: '¿Quién decide y quién firma? ¿Hay alguien más que tenga que aprobar?',
        clave: true,
      },
      {
        id: 'enc-calendario',
        texto: '¿Cuándo es la próxima liquidación y cuál es el calendario del mes?',
        pista:
          'Fechas de cierre de novedades, envío, liquidación y pago. Define cuánto margen real hay antes de que el riesgo se repita.',
        clave: true,
      },
      {
        id: 'enc-entregable',
        texto: '¿Qué entregable esperan y para cuándo?',
        pista: 'Informe escrito, presentación, propuesta con precio. Acordarlo ahí mismo.',
      },
      {
        id: 'enc-accesos',
        texto: '¿A qué vamos a tener acceso estos días?',
        pista:
          'Ver el sistema funcionando, base de datos, código, archivos de un mes real, y a la gente que lo opera. Pedirlo el primer día.',
        clave: true,
      },
      {
        id: 'enc-confidencialidad',
        texto: '¿Con qué reglas manejamos los datos que veamos?',
        pista:
          'Son haberes y deudas de miles de personas. Acuerdo de confidencialidad, y definir si nos podemos llevar muestras (mejor anonimizadas) o solo verlas ahí.',
      },
      {
        id: 'enc-interlocutor',
        texto: '¿Quién es nuestro contacto del día a día para lo que falte después de la visita?',
      },
    ],
  },
  {
    id: 'contexto',
    titulo: 'Actores y negocio',
    objetivo:
      'Quiénes intervienen y cuánto se mueve. Sin esto no se entiende qué rompe un error.',
    preguntas: [
      {
        id: 'ctx-actores',
        texto: '¿Qué organizaciones intervienen y qué hace cada una?',
        pista:
          'La entidad que da los créditos, el área de la provincia que liquida, el banco, comercios adheridos. Cargarlas también en Personas.',
        clave: true,
      },
      {
        id: 'ctx-codigo',
        texto: '¿Cómo funciona el código de descuento de la provincia?',
        pista:
          'Norma o convenio que lo habilita, a nombre de quién está, qué se puede descontar por ahí y qué no, si se renueva.',
        clave: true,
      },
      {
        id: 'ctx-productos',
        texto: '¿Qué se descuenta? Tipos de crédito y conceptos.',
        pista: 'Dinerarios, mercadería, cuota social, otros. Si cada uno tiene reglas distintas.',
      },
      {
        id: 'ctx-volumen',
        texto: '¿Cuánto se mueve por mes?',
        pista:
          'Cantidad de personas, cantidad de descuentos (renglones) y monto total. Y cuánto varía de un mes a otro.',
        clave: true,
      },
      {
        id: 'ctx-tope',
        texto: '¿Hay tope de descuento sobre el sueldo (cupo o afectación máxima)?',
        pista: 'Quién lo calcula, quién lo controla, y qué pasa con lo que no entra.',
        clave: true,
      },
      {
        id: 'ctx-prioridad',
        texto: 'Si varias entidades descuentan a la misma persona, ¿quién cobra primero?',
      },
      {
        id: 'ctx-plata',
        texto: '¿Cómo llega la plata? Recorrido completo desde el sueldo hasta la cuenta de la entidad.',
        pista: 'Quién retiene, quién transfiere, a qué cuenta y con qué demora.',
      },
    ],
  },
  {
    id: 'proceso',
    titulo: 'Proceso mes a mes',
    objetivo:
      'El recorrido real, no el ideal. Cada paso se carga también en «Pasos del proceso».',
    preguntas: [
      {
        id: 'pro-recorrido',
        texto: 'Que cuenten un mes completo de punta a punta, en orden.',
        pista:
          'Pedir que lo muestren haciéndolo, no que lo expliquen. Lo que hacen y lo que dicen que hacen no suele coincidir.',
        clave: true,
      },
      {
        id: 'pro-origen',
        texto: '¿De dónde sale la lista de lo que hay que descontar cada mes?',
        pista: 'Se genera sola desde las cuotas vigentes, o alguien la arma o la retoca a mano.',
        clave: true,
      },
      {
        id: 'pro-envio',
        texto: '¿Cómo, a quién y cuándo se manda? ¿Hay una hora de corte?',
        pista: 'Mail, portal, pendrive, FTP. Qué pasa si se manda tarde.',
        clave: true,
      },
      {
        id: 'pro-reenvio',
        texto: '¿Se puede mandar dos veces? ¿Qué pasa si se manda una corrección?',
        pista:
          'Si el segundo envío reemplaza o se suma al primero. Es la pregunta de fondo del incidente.',
        clave: true,
      },
      {
        id: 'pro-vuelta',
        texto: '¿Qué vuelve después de la liquidación?',
        pista:
          'Detalle de lo efectivamente descontado, lo rechazado y por qué. Formato y cuándo llega.',
        clave: true,
      },
      {
        id: 'pro-imputacion',
        texto: '¿Cómo se imputa lo cobrado a cada crédito?',
        pista: 'Automático o a mano. Qué pasa con los descuentos parciales.',
      },
      {
        id: 'pro-rechazos',
        texto: '¿Qué pasa con lo que no se pudo descontar?',
        pista: 'Sin cupo, baja, licencia, fallecido, jubilado. Se reintenta, se refinancia, se gestiona aparte.',
      },
      {
        id: 'pro-banco',
        texto: '¿Qué hace exactamente el banco y con qué información?',
        pista: 'Qué archivo recibe, de quién, y si valida algo o ejecuta lo que le llega.',
        clave: true,
      },
      {
        id: 'pro-manual',
        texto: '¿Qué pasos son manuales hoy?',
        pista: 'Copiar y pegar, Excel intermedio, renombrar archivos, tipear totales. Ahí viven los errores.',
        clave: true,
      },
      {
        id: 'pro-altas',
        texto: '¿Cómo entra un crédito nuevo y cuándo empieza a descontarse?',
      },
      {
        id: 'pro-bajas',
        texto: '¿Cómo se frena un descuento? Cancelación anticipada, baja, reclamo.',
        pista: 'Cuánto tarda en dejar de descontarse desde que se pide.',
      },
    ],
  },
  {
    id: 'incidente',
    titulo: 'El incidente',
    objetivo:
      'Reconstruir el error del doble descuento minuto a minuto. Es el caso testigo de todo lo demás.',
    preguntas: [
      {
        id: 'inc-cronologia',
        texto: 'Cronología: qué pasó, en qué orden, con fecha y hora.',
        pista: 'Sin buscar culpables: se pregunta qué permitió el sistema, no quién se equivocó.',
        clave: true,
      },
      {
        id: 'inc-accion',
        texto: '¿Qué acción exacta duplicó los descuentos?',
        pista:
          'Cargó dos veces el archivo, corrió dos veces un proceso, mandó dos envíos. Pedir que lo reproduzcan en pantalla.',
        clave: true,
      },
      {
        id: 'inc-permitio',
        texto: '¿Por qué el sistema lo dejó pasar? ¿Avisó algo?',
        clave: true,
      },
      {
        id: 'inc-deteccion',
        texto: '¿Quién lo detectó, cómo y cuánto después?',
        pista: 'Si lo detectó la gente reclamando, no hay control: anotarlo como hallazgo.',
        clave: true,
      },
      {
        id: 'inc-alcance',
        texto: '¿A cuántas personas afectó y por cuánto?',
      },
      {
        id: 'inc-correccion',
        texto: '¿Cómo se corrigió y quién puso la plata?',
        pista: 'Devolución, nota de crédito, compensación al mes siguiente. Cuánto tardó.',
      },
      {
        id: 'inc-cerrado',
        texto: '¿Quedó todo regularizado? ¿Hay casos sin resolver?',
      },
      {
        id: 'inc-antes',
        texto: '¿Qué otros errores hubo antes, aunque hayan sido chicos?',
        pista: 'Y los que casi pasan. Suelen contar más que el grande.',
        clave: true,
      },
      {
        id: 'inc-despues',
        texto: '¿Qué cambiaron desde entonces para que no se repita?',
      },
    ],
  },
  {
    id: 'sistema',
    titulo: 'Sistema actual',
    objetivo: 'Qué hay, quién lo hizo y qué tan tocable es. Define si se arregla o se reemplaza.',
    preguntas: [
      {
        id: 'sis-que',
        texto: '¿Qué sistema o sistemas usan? ¿Uno solo o varios más planillas?',
        clave: true,
      },
      {
        id: 'sis-tecnologia',
        texto: '¿En qué está hecho? Lenguaje, base de datos, escritorio o web.',
        clave: true,
      },
      {
        id: 'sis-quien',
        texto: '¿Quién lo hizo y quién lo mantiene hoy?',
        pista: 'Si esa persona o empresa sigue disponible y con qué vínculo.',
        clave: true,
      },
      {
        id: 'sis-codigo',
        texto: '¿Tienen el código fuente y son dueños del sistema?',
        pista: 'Si no hay fuentes, arreglarlo no es una opción real.',
        clave: true,
      },
      {
        id: 'sis-donde',
        texto: '¿Dónde corre? Servidor propio, PC de alguien, nube.',
      },
      {
        id: 'sis-backups',
        texto: '¿Hay backups? ¿Cada cuánto y alguna vez se probó restaurar uno?',
        clave: true,
      },
      {
        id: 'sis-usuarios',
        texto: '¿Cada persona entra con su usuario? ¿Hay permisos distintos?',
        pista: 'Usuarios compartidos = no se puede saber quién hizo qué.',
      },
      {
        id: 'sis-registro',
        texto: '¿Queda registro de quién hizo qué y cuándo?',
        clave: true,
      },
      {
        id: 'sis-pruebas',
        texto: '¿Hay un ambiente de prueba o todo se hace sobre datos reales?',
      },
      {
        id: 'sis-bien',
        texto: '¿Qué funciona bien y no quieren perder?',
        pista: 'Lo que ya confían. Evita reescribir lo que no hace falta.',
      },
      {
        id: 'sis-dolores',
        texto: '¿Qué les molesta del día a día, además del error grande?',
        pista: 'Lentitud, cuelgues, reportes que arman a mano.',
      },
      {
        id: 'sis-doc',
        texto: '¿Hay documentación, manuales o instructivos?',
      },
    ],
  },
  {
    id: 'datos',
    titulo: 'Datos y archivos',
    objetivo:
      'Lo que viaja entre las partes. Cada archivo se carga también en «Archivos e interfaces».',
    preguntas: [
      {
        id: 'dat-archivos',
        texto: '¿Qué archivos se intercambian, con quién y en qué formato?',
        pista: 'TXT de ancho fijo, CSV, Excel. Pedir el diseño de registro de cada uno.',
        clave: true,
      },
      {
        id: 'dat-muestra',
        texto: '¿Nos pueden dar un mes completo de ejemplo: lo enviado y lo que volvió?',
        pista: 'Idealmente el mes del incidente y uno normal. Sin esto no se puede probar nada.',
        clave: true,
      },
      {
        id: 'dat-identificador',
        texto: '¿Cómo se identifica a cada persona entre sistemas?',
        pista: 'DNI, CUIL, legajo. Qué pasa con quien tiene dos cargos o dos legajos.',
        clave: true,
      },
      {
        id: 'dat-calidad',
        texto: '¿Qué problemas de datos conocen?',
        pista: 'Duplicados, DNI mal cargados, personas que no cruzan con la planilla.',
      },
      {
        id: 'dat-historico',
        texto: '¿Cuánta historia hay guardada y hay que conservarla o migrarla?',
      },
      {
        id: 'dat-formato-fijo',
        texto: '¿Los formatos los impone la provincia o el banco, o se pueden negociar?',
      },
    ],
  },
  {
    id: 'controles',
    titulo: 'Controles',
    objetivo:
      'Qué frena hoy un error antes de que llegue a los sueldos. Lo que falte acá es el corazón de la propuesta.',
    preguntas: [
      {
        id: 'con-antes',
        texto: '¿Qué se revisa antes de enviar? ¿Quién lo revisa?',
        clave: true,
      },
      {
        id: 'con-dos-personas',
        texto: '¿El envío lo aprueba una segunda persona o lo hace una sola de punta a punta?',
        clave: true,
      },
      {
        id: 'con-totales',
        texto: '¿Se comparan totales contra el mes anterior o contra lo esperado?',
        pista: 'Cantidad de renglones y monto. Un total que se duplica salta a la vista si alguien lo mira.',
        clave: true,
      },
      {
        id: 'con-duplicados',
        texto: '¿Algo impide cargar o enviar dos veces el mismo período?',
        clave: true,
      },
      {
        id: 'con-conciliacion',
        texto: '¿Se concilia lo enviado contra lo descontado y contra lo acreditado?',
        pista: 'Tres números que tienen que cerrar. Quién lo hace y cada cuánto.',
        clave: true,
      },
      {
        id: 'con-receptor',
        texto: '¿La provincia o el banco validan algo de lo que reciben?',
      },
      {
        id: 'con-reversa',
        texto: 'Si se detecta un error después de enviar, ¿se puede frenar o revertir? ¿Hasta cuándo?',
        clave: true,
      },
      {
        id: 'con-simulacion',
        texto: '¿Se puede simular la liquidación antes de mandarla de verdad?',
      },
    ],
  },
  {
    id: 'operacion',
    titulo: 'Personas y operación',
    objetivo: 'Quién sostiene el proceso y qué tan frágil es eso.',
    preguntas: [
      {
        id: 'ope-quienes',
        texto: '¿Quiénes operan el proceso y qué hace cada uno?',
        clave: true,
      },
      {
        id: 'ope-una-persona',
        texto: '¿Qué pasa si la persona encargada falta el día del cierre?',
        clave: true,
      },
      {
        id: 'ope-capacitacion',
        texto: '¿Cómo aprendió cada uno? ¿Hay instructivo escrito?',
      },
      {
        id: 'ope-presion',
        texto: '¿Con cuánto tiempo y bajo qué presión se hace el cierre?',
        pista: 'Los errores de doble carga suelen pasar apurados y a última hora.',
      },
      {
        id: 'ope-reclamos',
        texto: '¿Cómo llegan los reclamos de la gente y quién los atiende?',
      },
      {
        id: 'ope-resistencia',
        texto: '¿Cómo ve el equipo un cambio de sistema?',
        pista: 'Escuchar a quien opera, a solas si se puede. Va a ser quien lo use.',
      },
    ],
  },
  {
    id: 'solucion',
    titulo: 'Solución y condiciones',
    objetivo: 'Qué quieren, con qué límites, y cómo se mide que salió bien.',
    preguntas: [
      {
        id: 'sol-prioridad',
        texto: 'Si solo se pudiera resolver una cosa, ¿cuál sería?',
        clave: true,
      },
      {
        id: 'sol-automatizar',
        texto: '¿Qué quieren automatizar y qué prefieren que siga pasando por una persona?',
      },
      {
        id: 'sol-plazo',
        texto: '¿Para cuándo lo necesitan funcionando?',
        clave: true,
      },
      {
        id: 'sol-restricciones',
        texto: '¿Qué no se puede cambiar?',
        pista: 'Formatos con la provincia o el banco, el sistema base, proveedores, normativa.',
        clave: true,
      },
      {
        id: 'sol-reemplazo',
        texto: '¿Imaginan arreglar lo que hay, sumarle una capa de control, o reemplazarlo?',
      },
      {
        id: 'sol-convivencia',
        texto: '¿Puede correr en paralelo con el sistema actual uno o dos meses?',
        pista: 'En algo que toca sueldos, salir en paralelo es casi obligatorio.',
      },
      {
        id: 'sol-exito',
        texto: '¿Cómo vamos a saber que funcionó?',
        pista: 'Cero doble descuento, cierre en menos horas, conciliación automática.',
      },
      {
        id: 'sol-presupuesto',
        texto: '¿Hay un presupuesto o una forma de contratación ya pensada?',
      },
      {
        id: 'sol-soporte',
        texto: '¿Quién lo va a mantener después y qué soporte esperan en los días de cierre?',
      },
      {
        id: 'sol-otros',
        texto: '¿Qué otros temas quieren sumar más adelante?',
        pista: 'En la llamada se habló de armar algo más grande después. Anotarlo, sin mezclarlo con lo urgente.',
      },
    ],
  },
  {
    id: 'cierre',
    titulo: 'Cierre de la visita',
    objetivo: 'No irse sin esto.',
    preguntas: [
      {
        id: 'cie-material',
        texto: '¿Nos llevamos todo el material pedido? Lo que falte, a Pendientes con responsable.',
        clave: true,
      },
      {
        id: 'cie-repaso',
        texto: 'Repasar con ellos los hallazgos principales antes de irnos.',
        pista: 'Que nada del informe los sorprenda después.',
      },
      {
        id: 'cie-pasos',
        texto: 'Próximos pasos acordados y fechas.',
        clave: true,
      },
    ],
  },
]

/* ------------------------------------------------------------------ */
/* Registros: listas que se van llenando durante la visita             */
/* ------------------------------------------------------------------ */

export interface Campo {
  id: string
  label: string
  tipo: 'texto' | 'largo' | 'opcion'
  opciones?: string[]
  /** El campo que hace de título del renglón. */
  titulo?: boolean
}

export interface Registro {
  id: string
  titulo: string
  singular: string
  objetivo: string
  campos: Campo[]
}

export const REGISTROS: Registro[] = [
  {
    id: 'personas',
    titulo: 'Personas',
    singular: 'persona',
    objetivo: 'Con quién hablamos y quién hace qué. Incluye a los que no estaban y habría que ver.',
    campos: [
      { id: 'nombre', label: 'Nombre', tipo: 'texto', titulo: true },
      { id: 'rol', label: 'Rol', tipo: 'texto' },
      {
        id: 'organizacion',
        label: 'Organización',
        tipo: 'opcion',
        opciones: ['Entidad', 'Provincia', 'Banco', 'Proveedor', 'Otra'],
      },
      { id: 'area', label: 'Área', tipo: 'texto' },
      { id: 'contacto', label: 'Contacto', tipo: 'texto' },
      { id: 'hace', label: 'Qué hace en el proceso', tipo: 'largo' },
    ],
  },
  {
    id: 'pasos',
    titulo: 'Pasos del proceso',
    singular: 'paso',
    objetivo: 'El proceso tal como es hoy, un paso por renglón. De acá sale el diseño del sistema.',
    campos: [
      { id: 'orden', label: 'N.º', tipo: 'texto' },
      { id: 'paso', label: 'Qué se hace', tipo: 'texto', titulo: true },
      { id: 'quien', label: 'Quién', tipo: 'texto' },
      { id: 'herramienta', label: 'Con qué', tipo: 'texto' },
      { id: 'modo', label: 'Modo', tipo: 'opcion', opciones: ['Manual', 'Semi', 'Automático'] },
      { id: 'entrada', label: 'Qué necesita', tipo: 'texto' },
      { id: 'salida', label: 'Qué produce', tipo: 'texto' },
      { id: 'control', label: 'Control que tiene hoy', tipo: 'texto' },
      { id: 'riesgo', label: 'Qué puede salir mal', tipo: 'largo' },
    ],
  },
  {
    id: 'archivos',
    titulo: 'Archivos e interfaces',
    singular: 'archivo',
    objetivo: 'Todo lo que viaja entre sistemas u organizaciones.',
    campos: [
      { id: 'nombre', label: 'Nombre', tipo: 'texto', titulo: true },
      { id: 'origen', label: 'De', tipo: 'texto' },
      { id: 'destino', label: 'A', tipo: 'texto' },
      { id: 'formato', label: 'Formato', tipo: 'opcion', opciones: ['TXT ancho fijo', 'CSV', 'Excel', 'PDF', 'Otro'] },
      { id: 'frecuencia', label: 'Cuándo', tipo: 'opcion', opciones: ['Mensual', 'Quincenal', 'A demanda'] },
      { id: 'canal', label: 'Cómo viaja', tipo: 'opcion', opciones: ['Mail', 'Portal web', 'FTP', 'Pendrive', 'WhatsApp', 'Otro'] },
      { id: 'muestra', label: 'Muestra', tipo: 'opcion', opciones: ['Falta pedir', 'Pedida', 'La tenemos'] },
      { id: 'notas', label: 'Notas', tipo: 'largo' },
    ],
  },
  {
    id: 'hallazgos',
    titulo: 'Hallazgos',
    singular: 'hallazgo',
    objetivo: 'Cada problema o riesgo que aparezca, en el momento. Es la materia prima del informe.',
    campos: [
      { id: 'titulo', label: 'Hallazgo', tipo: 'texto', titulo: true },
      { id: 'severidad', label: 'Severidad', tipo: 'opcion', opciones: ['Alta', 'Media', 'Baja'] },
      {
        id: 'tipo',
        label: 'Tipo',
        tipo: 'opcion',
        opciones: ['Falta un control', 'Paso manual', 'Depende de una persona', 'Datos', 'Seguridad', 'Sistema'],
      },
      { id: 'detalle', label: 'Qué pasa', tipo: 'largo' },
      { id: 'evidencia', label: 'Evidencia', tipo: 'texto' },
      { id: 'idea', label: 'Cómo se resolvería', tipo: 'largo' },
    ],
  },
  {
    id: 'pendientes',
    titulo: 'Pendientes',
    singular: 'pendiente',
    objetivo: 'Lo que quedaron en mandarnos y lo que quedamos en hacer.',
    campos: [
      { id: 'que', label: 'Qué', tipo: 'texto', titulo: true },
      { id: 'quien', label: 'Quién', tipo: 'texto' },
      { id: 'cuando', label: 'Para cuándo', tipo: 'texto' },
      { id: 'estado', label: 'Estado', tipo: 'opcion', opciones: ['Pendiente', 'Hecho'] },
    ],
  },
]

/* ------------------------------------------------------------------ */
/* Estados de una pregunta                                             */
/* ------------------------------------------------------------------ */

export const ESTADOS = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'respondida', label: 'Respondida' },
  { value: 'a_confirmar', label: 'A confirmar' },
  { value: 'no_aplica', label: 'No aplica' },
] as const
export type Estado = (typeof ESTADOS)[number]['value']

/** Una pregunta deja de contar como abierta cuando se respondió o no aplica. */
export const estaCerrada = (e: Estado) => e === 'respondida' || e === 'no_aplica'
