/**
 * Respuestas para marcar con un toque, por pregunta.
 *
 * En una reunión no hay manos para tipear: la mayoría de las respuestas
 * caen en un puñado de casos conocidos, y esos casos están acá. Lo que no
 * entre en ninguno se escribe en el campo de detalle, que sigue estando.
 *
 * La clave es el `id` de la pregunta en `guia.ts`. Se puede marcar más de
 * una, salvo en las de `UNICAS`, donde elegir una desmarca la otra.
 *
 * Lo marcado se guarda como TEXTO (`marcadas: string[]`), no como índice:
 * cambiar la redacción de una opción ya usada deja la marca vieja en el
 * informe pero sin botón que la muestre. Agregar opciones es gratis;
 * renombrarlas, no.
 */
export const OPCIONES: Record<string, string[]> = {
  // Encuadre
  'enc-alcance': ['Solo diagnóstico', 'Diagnóstico + propuesta', 'Diagnóstico + desarrollo'],
  'enc-decide': ['Quien nos contrató', 'Un consejo o comisión', 'Un funcionario', 'Hay que averiguarlo'],
  'enc-calendario': ['Este mes', 'Primera quincena', 'Segunda quincena', 'Nos pasan el calendario escrito'],
  'enc-entregable': ['Informe escrito', 'Presentación', 'Propuesta con precio', 'Plan de trabajo'],
  'enc-accesos': [
    'Ver el sistema en uso',
    'Base de datos',
    'Código fuente',
    'Archivos de un mes real',
    'Hablar con quienes operan',
    'Usuario de prueba',
  ],
  'enc-confidencialidad': [
    'Firmamos confidencialidad',
    'Solo ver ahí',
    'Muestras anonimizadas',
    'Muestras reales',
    'Sin definir',
  ],

  // Actores y negocio
  'ctx-actores': [
    'Cooperativa o mutual',
    'Área de liquidación de la provincia',
    'Banco',
    'Comercios adheridos',
    'Otras entidades con código',
    'Proveedor del sistema',
  ],
  'ctx-codigo': [
    'Por convenio',
    'Por decreto o resolución',
    'Se renueva cada tanto',
    'Propio de la entidad',
    'Compartido con otras',
    'No saben',
  ],
  'ctx-productos': [
    'Créditos dinerarios',
    'Créditos de mercadería',
    'Cuota social',
    'Seguros',
    'Servicios',
    'Otros',
  ],
  'ctx-volumen': ['Nos pasan el dato por escrito', 'Varía poco mes a mes', 'Varía mucho'],
  'ctx-tope': [
    'Lo calcula la provincia',
    'Lo calcula la entidad',
    'No hay tope',
    'Lo que no entra se rechaza',
    'Se descuenta parcial',
    'No saben',
  ],
  'ctx-prioridad': ['Por orden de llegada', 'Por norma', 'Proporcional', 'No saben'],
  'ctx-plata': [
    'La provincia retiene y transfiere',
    'El banco debita y acredita',
    'Se acredita en el mes',
    'Se acredita con demora',
    'Llega con detalle',
    'Llega sin detalle',
  ],

  // Proceso
  'pro-recorrido': ['Lo mostraron en pantalla', 'Solo lo contaron', 'Hay instructivo', 'Cargado en Pasos'],
  'pro-origen': ['Se genera sola del sistema', 'Se arma en Excel', 'Se retoca a mano', 'Mezcla de varias fuentes'],
  'pro-envio': ['Mail', 'Portal web', 'FTP', 'Pendrive o en mano', 'Hay hora de corte', 'Sin acuse de recibo'],
  'pro-reenvio': [
    'El segundo reemplaza',
    'El segundo se suma',
    'Depende de quién lo reciba',
    'No hay control de duplicado',
    'Nadie lo sabe',
  ],
  'pro-vuelta': ['Detalle por persona', 'Solo totales', 'Con motivo de rechazo', 'Llega tarde', 'No vuelve nada'],
  'pro-imputacion': ['Automática', 'Manual', 'Mixta', 'Los parciales a mano'],
  'pro-rechazos': [
    'Se reintenta al mes siguiente',
    'Se refinancia',
    'Cobranza aparte',
    'Queda sin seguimiento',
  ],
  'pro-banco': [
    'Ejecuta lo que le llega',
    'Valida algo',
    'Recibe de la entidad',
    'Recibe de la provincia',
    'No saben',
  ],
  'pro-manual': [
    'Copiar y pegar',
    'Excel intermedio',
    'Renombrar archivos',
    'Tipear totales',
    'Cargar el archivo a mano',
    'Enviar por mail a mano',
  ],
  'pro-altas': ['Se carga a mano', 'Lo carga el comercio', 'Empieza al mes siguiente', 'Depende de la fecha de corte'],
  'pro-bajas': ['Baja inmediata', 'Tarda un mes o más', 'A mano', 'Sin proceso definido'],

  // Incidente
  'inc-cronologia': ['Reconstruida con fechas', 'Parcial', 'Hay mails o registros', 'Solo de memoria'],
  'inc-accion': [
    'Cargó dos veces el archivo',
    'Corrió dos veces el proceso',
    'Mandó dos envíos',
    'Dos períodos superpuestos',
    'Lo reprodujeron en pantalla',
    'No está claro',
  ],
  'inc-permitio': [
    'No valida duplicados',
    'No avisó nada',
    'Avisó y se ignoró',
    'No pide confirmación',
    'No muestra totales',
  ],
  'inc-deteccion': [
    'Reclamos de la gente',
    'El banco',
    'La provincia',
    'Control interno',
    'El mismo día',
    'Días después',
  ],
  'inc-alcance': ['Todos los asociados', 'Una parte', 'No se sabe exacto'],
  'inc-correccion': [
    'Devolución por transferencia',
    'Compensación al mes siguiente',
    'Puso la plata la entidad',
    'Puso la plata la provincia',
    'Tardó días',
    'Tardó semanas',
  ],
  'inc-cerrado': ['Todo regularizado', 'Quedan casos', 'No saben'],
  'inc-antes': [
    'Descuentos de más',
    'Descuentos de menos',
    'Personas equivocadas',
    'Archivos rechazados',
    'Envíos atrasados',
    'Ninguno que recuerden',
  ],
  'inc-despues': ['Nada', 'Doble revisión manual', 'Cambio de persona', 'Cambio en el sistema', 'Instructivo nuevo'],

  // Sistema
  'sis-que': ['Un solo sistema', 'Varios sistemas', 'Sistema + Excel', 'Solo Excel'],
  'sis-tecnologia': [
    'Web',
    'Escritorio',
    'SQL Server',
    'MySQL o PostgreSQL',
    'Access o FoxPro',
    'Excel con macros',
    'No saben',
  ],
  'sis-quien': [
    'Empleado interno',
    'Proveedor externo activo',
    'Proveedor que ya no está',
    'Nadie lo mantiene',
  ],
  'sis-codigo': ['Tienen el código', 'No tienen el código', 'Son dueños', 'Es de un proveedor', 'No saben'],
  'sis-donde': ['Servidor propio', 'PC de una persona', 'Nube', 'Hosting del proveedor'],
  'sis-backups': ['Diario', 'Semanal', 'Manual, cuando se acuerdan', 'No hay', 'Se probó restaurar', 'Nunca se probó'],
  'sis-usuarios': ['Usuario por persona', 'Usuario compartido', 'Permisos por rol', 'Todos pueden todo'],
  'sis-registro': ['Sí, completo', 'Parcial', 'No'],
  'sis-pruebas': ['Hay ambiente de prueba', 'Todo sobre datos reales'],
  'sis-bien': ['Carga de créditos', 'Cuenta corriente', 'Consultas', 'Reportes', 'Nada en particular'],
  'sis-dolores': [
    'Lento',
    'Se cuelga',
    'Reportes a mano',
    'Datos duplicados',
    'Difícil de usar',
    'Depende de una persona',
  ],
  'sis-doc': ['Sí, actualizada', 'Sí, vieja', 'No hay'],

  // Datos
  'dat-archivos': ['TXT de ancho fijo', 'CSV', 'Excel', 'PDF', 'Hay diseño de registro', 'Cargados en Archivos'],
  'dat-muestra': [
    'Mes del incidente',
    'Un mes normal',
    'Lo enviado',
    'Lo que volvió',
    'Quedaron en mandarlo',
    'No pueden darlo',
  ],
  'dat-identificador': ['DNI', 'CUIL', 'Legajo', 'N.º de socio', 'Hay gente con dos cargos'],
  'dat-calidad': [
    'Duplicados',
    'DNI mal cargados',
    'No cruzan con la planilla',
    'Datos desactualizados',
    'Ninguno conocido',
  ],
  'dat-historico': ['Menos de 1 año', '1 a 5 años', 'Más de 5 años', 'Hay que migrarla', 'Solo consultarla'],
  'dat-formato-fijo': ['Los impone la provincia', 'Los impone el banco', 'Se pueden negociar', 'No saben'],

  // Controles
  'con-antes': ['Nada', 'Totales a ojo', 'Lo revisa otra persona', 'Muestreo de casos', 'Checklist escrito'],
  'con-dos-personas': ['Una sola persona', 'Aprueba una segunda', 'Depende del mes'],
  'con-totales': ['Sí, siempre', 'A veces', 'No'],
  'con-duplicados': ['El sistema lo bloquea', 'Solo un aviso', 'Nada lo impide'],
  'con-conciliacion': [
    'Enviado vs. descontado',
    'Descontado vs. acreditado',
    'Automática',
    'Manual en Excel',
    'No se concilia',
  ],
  'con-receptor': ['La provincia valida', 'El banco valida', 'Nadie valida', 'No saben'],
  'con-reversa': ['Se puede frenar antes del pago', 'Solo antes del corte', 'No se puede', 'Nunca se probó'],
  'con-simulacion': ['Sí', 'No', 'Se podría'],

  // Personas y operación
  'ope-quienes': ['Una persona', '2 o 3', 'Más de 3', 'Cargados en Personas'],
  'ope-una-persona': ['Hay reemplazo capacitado', 'Lo hace otro como puede', 'Se frena todo', 'Nunca pasó'],
  'ope-capacitacion': ['Le enseñó el anterior', 'Solo, probando', 'Hay instructivo', 'Lo capacitó el proveedor'],
  'ope-presion': ['Con días de margen', 'El último día', 'A última hora', 'Fuera de horario'],
  'ope-reclamos': ['Presencial', 'Teléfono', 'WhatsApp', 'Por la provincia', 'Con registro', 'Sin registro'],
  'ope-resistencia': ['Lo piden', 'Indiferentes', 'Con dudas', 'Resistencia'],

  // Solución
  'sol-prioridad': [
    'Que no se repita el doble descuento',
    'Conciliación',
    'Menos trabajo manual',
    'Saber quién hizo qué',
    'Reportes',
  ],
  'sol-automatizar': [
    'Armado del archivo',
    'Validaciones',
    'Envío',
    'Conciliación',
    'Imputación',
    'Aprobación final humana',
  ],
  'sol-plazo': ['Antes de la próxima liquidación', '1 a 2 meses', '3 a 6 meses', 'Sin fecha'],
  'sol-restricciones': [
    'Formatos de la provincia',
    'Formatos del banco',
    'El sistema base',
    'El proveedor actual',
    'Normativa',
    'Presupuesto',
  ],
  'sol-reemplazo': ['Arreglar lo que hay', 'Capa de control encima', 'Reemplazarlo', 'No lo tienen claro'],
  'sol-convivencia': ['Sí', 'No', 'Hay que consultarlo'],
  'sol-exito': [
    'Cero doble descuento',
    'Cierre en menos tiempo',
    'Conciliación automática',
    'Menos reclamos',
    'Registro de quién hizo qué',
  ],
  'sol-presupuesto': [
    'Hay presupuesto',
    'Contratación directa',
    'Licitación o concurso',
    'Abono mensual',
    'Sin definir',
  ],
  'sol-soporte': ['Nosotros', 'Equipo interno', 'Proveedor actual', 'Guardia en días de cierre'],

  // Cierre
  'cie-material': ['Sí, todo', 'Falta: cargado en Pendientes'],
  'cie-repaso': ['Hecho', 'No se pudo'],
  'cie-pasos': [
    'Mandamos informe',
    'Mandamos propuesta',
    'Nos mandan archivos',
    'Segunda visita',
    'Reunión virtual',
  ],
}

/** Preguntas donde las opciones se excluyen entre sí. */
export const UNICAS = new Set([
  'enc-alcance',
  'inc-alcance',
  'inc-cerrado',
  'sis-que',
  'sis-registro',
  'sis-pruebas',
  'sis-doc',
  'con-dos-personas',
  'con-totales',
  'con-duplicados',
  'con-simulacion',
  'ope-resistencia',
  'sol-plazo',
  'sol-reemplazo',
  'sol-convivencia',
  'cie-material',
  'cie-repaso',
])
