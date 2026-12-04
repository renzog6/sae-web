# Plan de implementación: cajas de efectivo y tesorería

**Estado:** en progreso
**Última actualización:** 4 de diciembre de 2026

Este plan se actualizará conforme avance la implementación. Se marcarán con `[x]`
únicamente los pasos realizados y verificados.

## Objetivo y alcance

Implementar el manejo de cajas de efectivo para registrar ingresos, egresos,
pagos a empresas y empleados, transferencias entre cajas, rendiciones de gastos,
cierres y comprobantes PDF. Cada saldo debe poder reconstruirse a partir de un
libro auditable de movimientos.

El módulo no reemplaza la liquidación de sueldos ni genera comprobantes fiscales.
Los recibos PDF son comprobantes internos de caja, no comprobantes fiscales.

## Decisiones funcionales propuestas

- Separar **tipo de movimiento** (ingreso, egreso, transferencia, apertura o
  ajuste) de **motivo del pago** (`EXPENSE`, `EMPLOYEE_ADVANCE`, `SALARY`,
  `OTHER`). Los gastos tendrán además una categoría controlada, por ejemplo
  combustible, viáticos o mantenimiento. `OTHER` requerirá una justificación.
- Un pago tendrá como destinatario una empresa o un empleado, nunca ambos. Si
  existen pagos a terceros que no estén representados por `Company` o `Employee`,
  se deberá acordar un catálogo de beneficiarios antes de ampliar el alcance.
- Una caja secundaria podrá asignarse a un empleado custodio. El custodio es una
  relación laboral; el usuario autenticado que registra, aprueba o paga queda
  guardado por separado para auditoría.
- Transferir dinero a una caja asignada es un movimiento interno, no un gasto ni
  un adelanto al empleado. El gasto se registra cuando se realiza desde esa caja.
  Los adelantos pagados directamente a empleados sí requieren rendición.
- Los movimientos contabilizados no se borran ni editan: se corrigen mediante
  reversas y nuevos movimientos. Las transferencias crean sus dos lados dentro
  de una sola transacción.
- Los importes se almacenan como `Decimal`; el saldo no se acepta desde el
  navegador como fuente de verdad. Los egresos no pueden superar el saldo
  disponible. V1 seguirá la moneda única implícita de las tablas actuales, sin
  conversiones; antes de habilitarlo en producción se debe confirmar que todas
  las cajas operen en la misma moneda.
- ADMIN tendrá acceso completo. USER sólo verá cajas asignadas a su cuenta y
  podrá registrar ingresos/egresos y preparar/presentar rendiciones. Pagos,
  transferencias, cierres, ajustes y revisión de rendiciones quedan reservados a
  ADMIN. Un usuario no podrá aprobar su propia rendición.
- La caja asignada a un USER debe tener también un empleado custodio, ya que el
  modelo no relaciona cuentas de usuario con legajos.
- Un adelanto pagado puede conciliarse con varias rendiciones del mismo empleado
  y caja. Se permiten avances parciales; gastos aprobados más devoluciones no
  pueden superar el importe pagado. Las rendiciones presentadas reservan saldo
  para evitar comprometer dos veces el mismo adelanto; la caja no se cierra
  mientras quede saldo de adelantos sin conciliar. Una rendición sin adelanto se
  trata como reembolso desde la caja al aprobarse.
- El pago de un adelanto ya registra la salida de efectivo. Sus rendiciones
  vinculadas clasifican y justifican el gasto, pero no vuelven a descontarlo del
  saldo de caja. Las rendiciones sin adelanto sí registran egresos de caja al
  aprobarse. Una devolución parcial o final se registra como ingreso en la caja
  original del adelanto; cada movimiento conserva su actor y fecha.
- No se permite crear una rendición sin vínculo si el empleado tiene un
  adelanto pendiente en esa caja. Tampoco se puede reversar un adelanto que ya
  tenga rendiciones vinculadas.
- ADMIN puede cerrar una caja directamente, sin doble aprobación. El cierre se
  bloquea mientras tenga rendiciones en borrador o presentadas, o adelantos
  pagados con saldo por conciliar.
- La categoría `SALARY` solamente identifica un pago de caja. Nómina, descuentos,
  impuestos y recibos de sueldo quedan fuera de este alcance.

## Estado actual verificado

- La base local contiene `cash_boxes`, `cash_movements`, `cash_box_closures`,
  `cash_renditions`, `cash_rendition_items`, `payment_orders` y `cash_receipts`.
- Se inspeccionaron sus definiciones DDL y relaciones sin consultar registros de
  transacciones individuales. Un conteo agregado por tipo confirma que hoy no hay
  movimientos registrados; los saldos actuales parten de `initialBalance`. Las
  cajas y órdenes de pago apuntan a empresas; los actores apuntan a usuarios. No
  hay relaciones directas de tesorería con empleados.
- `cash_boxes` ya tiene caja padre y responsable por usuario/nombre. Las
  rendiciones se asocian a usuarios; `payment_orders` conserva datos del
  beneficiario como texto. Algunas tablas existentes conservan columnas legadas
  con rutas de archivos; no se implementan cargas ni flujos de adjuntos en esta
  fase y quedan fuera del alcance actual.
- Al inicio del trabajo el código no contenía modelos Prisma ni módulos de
  tesorería; las tablas se mapearon después al esquema y se implementaron módulos
  API y UI descritos en las fases siguientes.
- La base registraba como aplicada `20261106170000_create_treasury_tables`, pero
  ese directorio de migración no estaba en el checkout. Se agregó una migración
  de recuperación idempotente basada en el DDL inspeccionado, sin reescribir el
  historial anterior. Se aplicó localmente con `migrate deploy`; la operación
  preservó las tablas existentes, y `migrate status` y `migrate diff` quedaron
  limpios.
- La generación actual de PDF de vacaciones usa `pdf-lib` para completar y
  aplanar un formulario PDF. Existe `assets/template_recibo_caja.pdf`, aportado
  para este trabajo: es de una página y no tiene campos AcroForm; el recibo se
  completará superponiendo contenido y se conservará la plantilla original.
- Se mapearon las seis tablas preexistentes en Prisma y se agregaron
  custodio/beneficiario empleado, finalidad de pago, catálogo de categorías,
  transferencias y recibos PDF internos.
  Las migraciones de recuperación y extensión se aplicaron localmente; Prisma
  valida el esquema, `migrate status` está al día y `migrate diff` no detecta
  diferencias.
- Se añadieron y aplicaron campos de auditoría para la creación de cajas y el
  rechazo de rendiciones, además del vínculo explícito entre transferencias
  originales y sus reversas.
- Se completaron reglas de acceso para USER por caja responsable y empresa,
  vínculo de adelantos con rendiciones, conciliación parcial con límite contra
  sobregiros, devoluciones múltiples como ingresos enlazados y reversa de pagos.
  Las operaciones de rendición requieren caja abierta y no se cierra una caja
  con rendiciones pendientes ni adelantos sin conciliar.
- Las rendiciones presentadas reservan el importe frente a nuevas rendiciones y
  devoluciones, y el detalle y selección de adelantos muestran importes
  conciliados, devueltos, reservados y disponibles.
- Se generan recibos PDF de movimientos y se guardan en la base con número único
  y hash verificable; el historial permite descargarlos con autorización por caja.
- Se implementó la interfaz de tesorería en `/treasury`: resumen de saldos,
  navegación por cajas/movimientos, transferencias, pagos y rendiciones. El
  menú y la página permiten ADMIN y USER, con secciones y acciones diferenciadas.
  Se regeneraron OpenAPI y los tipos del frontend.

## Fases y checklist

### 0. Relevamiento y seguridad de migraciones

- [x] Revisar la estructura actual de empresas, empleados, usuarios, archivos y
  generación de PDF.
- [x] Inspeccionar DDL y claves foráneas de las seis tablas de tesorería sin leer
  registros de negocio ni modificar la base.
- [x] Revisar sólo el conteo agregado de movimientos: no hay movimientos actuales,
  por lo que `initialBalance` es la base de saldo y no se duplicará con un
  movimiento `OPENING_BALANCE`.
- [x] Como el SQL original no estaba disponible en las ramas locales, agregar una
  migración de recuperación idempotente a partir del DDL real; aplicarla sin
  resetear ni reescribir la migración histórica y verificar el diff Prisma.
- [ ] Confirmar moneda, numeración de recibos, representación de beneficiarios,
  reglas de aprobación y el tratamiento de saldos sobrantes.

### 1. Modelo de datos y migraciones

- [x] Incorporar al esquema Prisma las seis tablas existentes, preservando nombres,
  tipos, índices y claves foráneas; la comparación DDL quedó sin diferencias.
- [x] Relacionar cajas con empresa y empleado custodio; relacionar órdenes y pagos
  con empresa o empleado. La exclusividad de destinatario queda validada en API
  para no invalidar órdenes históricas.
- [x] Añadir finalidad de pago, categorías controladas, numeración de recibos y
  relación de empleados a rendiciones; las columnas legadas de rutas de archivos
  se conservan, pero no se ofrecen flujos de adjuntos.
- [x] Modelar transferencias vinculadas y preservar el soporte existente para
  reversas y ajustes sin editar movimientos históricos.
- [x] Aplicar localmente migraciones aditivas compatibles, sin resetear la base;
  validar `migrate status` y `migrate diff` sin diferencias.
- [x] Registrar quién crea una caja y quién rechaza una rendición; relacionar las
  transferencias reversadas con su transferencia original.
- [x] Añadir auditoría de la devolución de una rendición y de la reversa de una
  orden de pago; añadir el estado `REVERSED` para pagos.
- [x] Vincular rendiciones opcionalmente a órdenes de adelanto y soportar una
  relación uno-a-varios, con devolución registrada en varios movimientos.

### 2. Backend de tesorería

- [x] Crear módulo NestJS con DTOs validados, servicios y controladores específicos;
  no exponer CRUD genérico para operaciones financieras.
- [ ] Implementar bajas controladas/reactivación de cajas y gestión de custodios.
- [x] Implementar alta de caja, saldo inicial, asignación de custodio y consulta
  de saldos calculados.
- [x] Implementar ingresos, egresos, pagos a empresa/empleado, adelantos y
  categorías con validación de destinatario, empresa y saldo.
- [x] Implementar transferencias atómicas entre cajas, listarlas y reversarlas con
  movimientos de salida/entrada vinculados.
- [x] Implementar borrador, presentación, consulta, aprobación y rechazo de
  rendiciones; persistir motivo y actor de rechazo.
- [x] Conciliar los gastos aprobados y devoluciones con el importe del adelanto,
  admitir conciliación parcial sin excedentes y distinguir rendiciones vinculadas
  de reembolsos desde caja para evitar descontar el adelanto dos veces; reservar
  importes de rendiciones presentadas contra nuevos compromisos.
- [x] Implementar cierres y arqueos, registrando saldo del sistema, saldo contado,
  diferencia, responsable y aprobador.
- [x] Aplicar permisos explícitos: ADMIN completo; USER limitado a cajas asignadas,
  movimientos y rendiciones propias. Pagos, transferencias, ajustes, cierres y
  revisión de rendiciones sólo están disponibles para ADMIN.
- [x] Mantener cierre directo por ADMIN, sin doble aprobación; bloquearlo si quedan
  rendiciones en borrador, presentadas o aprobadas.
- [x] Impedir que el solicitante apruebe o rechace su rendición y registrar actores
  y motivos de las operaciones auditadas.
- [ ] Impedir borrado físico de movimientos contabilizados; exponer reversa con
  motivo para movimientos manuales y transferencias; completar reversas de gastos
  contabilizados desde rendiciones.
- [x] Reversar pagos únicamente desde ADMIN, generando el ingreso de reembolso en
  la caja original, enlazándolo al egreso y registrando actor, fecha y motivo.
- [x] Bloquear la reversa de adelantos con rendiciones vinculadas y el cierre de
  cajas con adelantos pagados que aún no estén totalmente conciliados.
- [x] Añadir pruebas focalizadas para reversa de transferencia, protección contra
  doble reversa, rechazo, reversa de pago, devolución, acceso a cajas y cierre con
  rendiciones abiertas, además de reservas de adelantos y prevención de doble
  compromiso; backend pasa build, lint y pruebas focalizadas.

### 3. Recibos PDF

- [x] Generar recibos de ingreso/egreso y comprobantes de ajuste sobre la plantilla
  PDF de caja. Las transferencias conservan su número `TR-*`; su comprobante
  independiente queda fuera de esta fase.
- [x] Asignar números únicos y almacenar dentro de la misma transacción una copia
  inmutable del PDF junto con su SHA-256 en `cash_receipts`.
- [x] Incluir caja, empresa, contraparte, identificación/domicilio disponibles,
  importe en números y letras, concepto, fecha, número y usuarios responsables.
- [x] Exponer la descarga PDF con autorización por caja y verificación de
  integridad; el frontend ya ofrece la acción desde el historial de movimientos.
### 4. Frontend

- [x] Crear API, tipos y hooks de tesorería siguiendo los patrones
  existentes del frontend.
- [x] Crear consulta de cajas con saldo calculado, estado, custodio y movimientos;
  incluir registro de ingresos/egresos y cierre/arqueo.
- [x] Crear formularios de pagos a empresa/empleado, transferencias y reversas,
  con validación de importes y confirmación de pago.
- [x] Crear flujo de rendición con borrador, gastos, presentación, aprobación,
  rechazo y conciliación de adelantos.
- [x] Mostrar a USER sólo sus cajas asignadas y habilitar movimientos/rendiciones;
  mantener pagos, transferencias y cierres como acciones exclusivas de ADMIN.
- [x] Incorporar asignación de usuario custodio, devolución de rendición y reversa
  de pago con confirmación explícita de reembolso.
- [x] Permitir seleccionar adelantos pagados disponibles, distinguir gastos desde
  caja y mostrar importes conciliados, devueltos, reservados y disponibles.
- [x] Descargar recibos PDF desde el historial de movimientos.
- [ ] Agregar filtros históricos y consulta de arqueos anteriores.
- [ ] Crear una sección de ayuda accesible desde el módulo que explique saldos,
  ingresos/egresos, pagos, transferencias, adelantos, rendiciones, devoluciones,
  cierres y permisos de ADMIN/USER.
- [x] Mostrar la navegación a ADMIN y USER, proteger la ruta para usuarios
  autenticados y mantener autorización y validación de operaciones en backend.

### 5. Verificación, despliegue y documentación

- [ ] Añadir pruebas unitarias para saldos, concurrencia, transferencias, reversas,
  pagos, adelantos, rendiciones, permisos y cierres.
- [ ] Añadir pruebas de integración para migraciones, relaciones, recibos y
  descargas autorizadas.
- [x] Probar PDFs de ingreso/egreso, precisión decimal, número, contenido
  inmutable/hash y errores explícitos ante una plantilla ausente.
- [x] Ejecutar 21 pruebas focalizadas de tesorería, build/lint backend,
  typecheck/lint/build frontend, validar Prisma y regenerar OpenAPI/tipos.
- [ ] Validar migraciones con datos de prueba y documentar el procedimiento seguro
  de despliegue/rollback sin pérdida de movimientos.
- [x] Actualizar los README de raíz, backend y frontend, además de
  `ESTADO-ACTUAL.md`; mantener documentada la ayuda del módulo como pendiente.

### 6. Rediseño de la pantalla y del recibo (4 de diciembre de 2026)

- [x] Rehacer `assets/template_recibo_caja.pdf`: la anterior tenía la tabla de
  referencias rota (los visores estrictos fallaban al abrir el recibo), traía
  «RCM SA» fijo y se completaba tapando zonas con rectángulos blancos. La
  nueva es una hoja A4 con el recibo en la mitad superior y la inferior en
  blanco, y campos de formulario (`titulo`, `numero`, `fecha`,
  `etiquetaContraparte`, `contraparte`, `documento`, `domicilio`, `empresa`,
  `sumaEnLetras`, `concepto`, `categoria`, `total`). Se rehace con
  `npx tsx scripts/build-receipt-template.ts` o se edita a mano manteniendo
  los nombres de los campos.
- [x] El recibo se genera cada vez que se pide, completando y aplanando la
  plantilla como la notificación de vacaciones. `cash_receipts` sólo guarda
  el número; la migración `20261204130000_cash_receipts_generated_on_request`
  quitó las columnas `content` y `sha256`.
- [x] Contenido simplificado a pedido: título según el tipo («ORDEN DE PAGO /
  RECIBO», «RECIBO», «COMPROBANTE DE AJUSTE»), número, fecha, contraparte con
  CUIT y domicilio, empresa, importe en letras, concepto con categoría, total
  y firma. Sin duplicado, caja, CUIT de la empresa, quién registró ni quién
  autorizó (siguen guardados en el movimiento).
- [x] Reemplazar los caracteres que la fuente del PDF no puede codificar
  (emojis, flechas) en vez de fallar al registrar el movimiento.
- [x] Corregir el importe en letras: «veintiún mil», «ciento un mil», «un millón
  de pesos».
- [x] Serializar los `Decimal` de Prisma como texto en toda la API
  (`DecimalSerializerInterceptor`). `ClassSerializerInterceptor` los convertía
  en `{ d, e, s }` y el saldo inicial se mostraba en cero.
- [x] «Nueva caja» pasa a un botón del encabezado con su propio diálogo. Se
  sacaron del alta de caja los campos «Recibido de», «CUIT / CUIL / DNI» y
  «Domicilio», que estaban mal ubicados: corresponden al movimiento y no
  llegaban nunca al recibo.
- [x] Caja seleccionada con encabezado (saldo, estado, responsable) y acciones
  Ingreso, Egreso, Ajuste y Cerrar caja, cada una en un diálogo. El egreso
  muestra el saldo resultante y avisa si no alcanza.
- [x] Movimientos con filtro por tipo, búsqueda, importes con signo, categoría,
  estado de reversa y totales de entradas y salidas.
- [x] Vista previa del recibo dentro de la app, que se abre sola al registrar
  un movimiento, con «Descargar» y «Abrir para imprimir».
- [x] Transferencias, órdenes de pago y rendiciones: el alta pasa a un diálogo;
  las confirmaciones y reversas dejan `window.confirm`/`window.prompt` por
  diálogos propios. Estados con color.
- [x] Exportar a Excel los movimientos de una caja con rango de fechas
  (`GET /treasury/cash-boxes/:id/movements/export?from=&to=`, fechas
  inclusivas). Planilla con saldo inicial del período, saldo corrido por
  movimiento, entradas, salidas y saldo final, filtros y encabezado fijo. En
  la pantalla, diálogo con atajos (este mes, mes anterior, últimos 30 días,
  este año, todo) y fechas a elección.
- [x] Seleccionar varios movimientos y descargar sus recibos en un solo PDF
  (`POST /treasury/movements/receipts`, hasta 100). Verifica acceso a cada
  caja y genera cada recibo desde la plantilla; ordena por fecha.
- [x] Corregir el egreso con finalidad «Otro»: el diálogo ocultaba la
  categoría y el backend la exige en todo egreso (400). Se quitó el selector
  de finalidad: todo egreso elige categoría, «Otros» queda al final y exige
  concepto (también validado en el backend).
- [x] Nueva categoría de gasto «Donaciones y colaboraciones» (`DONATION`),
  migración `20261204160000_add_donation_expense_category`.
- [x] Los avisos de éxito y error de tesorería no se veían: usan `toast` de
  `sonner` y su `<Toaster />` no estaba montado. Se montó en `app/layout.tsx`
  (también alcanza a reportes y sesión).
- [x] Cerrar caja: el error queda dentro del diálogo y el backend dice qué lo
  bloquea (adelantos sin rendir con empleado y saldo, órdenes pendientes o
  rendiciones abiertas) y dónde resolverlo.
- [x] Nueva rendición con adelanto daba 400: el selector de empleado queda
  deshabilitado al elegir un adelanto y el navegador no lo enviaba
  (`employeeId: 0`). El formulario ahora toma caja, adelanto y empleado del
  estado.
- [x] Los errores de validación llegaban como «Bad Request Exception»: el
  filtro global (`AllExceptionsFilter`) ahora devuelve el detalle de
  `ValidationPipe` («Datos inválidos: …»).
- [ ] Ver arqueos anteriores y filtrar en pantalla los movimientos por fecha
  (el Excel ya admite rango; sigue pendiente de la fase 4).
- [ ] Autocompletar la contraparte con empleados y empresas, para no tipear
  nombre, CUIT y domicilio.

## Criterios de aceptación

- Todo saldo mostrado coincide con el libro de movimientos y no se modifica
  manualmente desde el cliente.
- Transferir entre cajas cambia ambos saldos de forma atómica y no se contabiliza
  como gasto de la empresa.
- Los movimientos manuales de ingreso, egreso y ajuste tienen motivo, caja,
  responsable y recibo interno; los gastos pueden vincularse a categoría y
  contraparte.
- Las rendiciones relacionan cada gasto con una caja/empleado, admiten aprobación
  independiente y muestran cualquier diferencia o saldo no rendido.
- Empresa y empleado son destinatarios diferenciados; una operación no puede
  apuntar a ambos ni asociar una caja con un empleado de otra empresa.
- La corrección de un movimiento conserva el original y deja trazabilidad.
- La solución puede desplegarse sobre la base existente sin resetearla ni perder
  los movimientos actuales.
