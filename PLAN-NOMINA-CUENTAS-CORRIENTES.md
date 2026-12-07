# Propuesta: haberes, liquidación mensual y cuentas corrientes del personal

**Estado:** propuesta para revisar. No se tocó código, esquema ni base de datos.
**Fecha:** 7 de diciembre de 2026.
**Insumos:** `sae-backend` (commit `79105dc`), `sae-frontend` (`74f9dc8`) y la planilla
`_Empleados_Detalle de Haberes.xlsx`.

> **Antes de seguir, hay que resolver un punto legal (§8.1).** La Ley 27.802, de
> modernización laboral y vigente desde marzo de 2026, exige pagar las remuneraciones
> **sólo por acreditación en una cuenta bancaria** a nombre del trabajador. Pagar en
> efectivo, por Tesorería, el remanente del sueldo (§3.4 del pedido) puede ser
> incompatible con esa norma. La fase de pagos en efectivo (fase 6) queda supeditada a
> que un contador o abogado laboralista lo valide.

---

## Versión 1 (alcance acordado el 07/12/2026)

> La planilla era sólo un ejemplo. Lo que se busca es **un manejo simple de la cuenta
> de cada empleado**:
> 1. se liquida el sueldo;
> 2. se deposita en el banco el **neto del recibo** del estudio contable;
> 3. la **diferencia** se paga en efectivo.
>
> Más adelante se irá mejorando. Esta sección **manda sobre el resto del documento**.
> De las secciones 3 a 11, lo que no está acá queda como **evolución futura**.

### V1.1 Ejemplo de referencia

| Fecha | Categoría | Medio de pago | Detalle | Debe | Haber | Saldo |
|---|---|---|---|---:|---:|---:|
| fin de mes | Haberes | | 2026-11 | | 2.600.000,00 | 2.600.000,00 |
| día ~8 | Pago | Depósito caja de ahorro | | 1.594.149,48 | | 1.005.850,52 |
| día ~8 | Pago | Depósito cuenta judicial | Retención alimentos | 473.537,37 | | 532.313,15 |
| día ~8 | Pago | Efectivo | | 530.000,00 | | 2.313,15 |

- **Haberes** es el **sueldo acordado con el empleado** (sueldo interno) y se acredita
  en el Haber.
- **Depósito en caja de ahorro** es el **neto del recibo** que entrega el estudio
  contable.
- **Depósito en cuenta judicial** es la retención por alimentos, cuando corresponde.
- **Efectivo** es la diferencia. Se puede **redondear**: el resto (2.313,15) queda como
  saldo y pasa al mes siguiente.

### V1.2 Qué incluye

1. **Sueldo acordado por empleado, con historial.** Un importe y la fecha desde la que
   rige. Un cambio no modifica los meses ya liquidados.
2. **Cuenta corriente por empleado.** Es un libro de movimientos que no se edita y
   tiene saldo calculado. Las columnas son las de la imagen: fecha, categoría, medio
   de pago, detalle, debe, haber y saldo.
3. **Liquidación del mes, para todos los empleados en una pantalla.**
   - El usuario elige el mes y ve una fila por empleado activo con: saldo anterior,
     haberes (precargado con el sueldo vigente y editable), neto del recibo (se carga
     a mano), retención judicial (opcional) y **efectivo sugerido**.
   - El efectivo sugerido se calcula así:
     `saldo anterior + haberes − neto del recibo − retención`.
   - Al confirmar, se acreditan los **Haberes** de todos los empleados. No puede haber
     dos liquidaciones del mismo mes.
4. **Depósitos.** Con «Registrar depósitos» y una fecha, se generan los débitos
   «Pago / Depósito CA» y «Pago / Depósito CJ» de cada empleado. Hay un **reporte de
   depósitos en PDF y en Excel** (empleado, CUIL, banco, CBU o alias, importe y total).
5. **Efectivo por Tesorería.** Con «Generar pagos en efectivo» se crea, por empleado,
   una **orden de pago de Tesorería** con finalidad «Sueldo» y el importe sugerido
   (editable, por ejemplo redondeado). Cuando el cajero la paga en Tesorería, se
   registra el débito «Pago / Efectivo» en la cuenta del empleado. Si la orden se
   reversa en Tesorería, el débito también se reversa.
6. **Movimientos sueltos:**
   - **adelanto** en efectivo (orden de pago de Tesorería) o por depósito (débito);
   - **gastos u otro pago** (crédito);
   - **otro descuento** (débito);
   - **ajuste** y **reversa** con motivo, sólo para ADMIN.
7. **Excel:** estado de cuenta de un empleado (con saldo inicial, movimientos, saldo
   corrido y totales) y saldos de todos los empleados.
8. **Saldo inicial** de cada empleado, tomado de la planilla actual en la fecha de
   corte.

### V1.3 Qué queda para más adelante

- Conceptos recurrentes en el perfil (bonos fijos).
- Planes de descuento en cuotas.
- Lotes bancarios con estados reportado, ejecutado y confirmado.
- Permisos finos y separación entre quien prepara y quien aprueba (en V1 todo es
  ADMIN).
- Importar netos desde archivo.
- Conciliación automática.
- Migrar el historial completo desde 2011.

### V1.4 Modelo de datos mínimo

```prisma
model EmployeeSalary {               // sueldo acordado, con historial
  id            Int      @id @default(autoincrement())
  employeeId    Int
  amount        Decimal  @db.Decimal(15, 2)
  effectiveFrom DateTime @db.Date
  reason        String?  @db.VarChar(191)
  createdById   Int
  createdAt     DateTime @default(now()) @db.DateTime(3)
  @@unique([employeeId, effectiveFrom])
  @@map("employee_salaries")
}

enum EmployeeEntryCategory { SALDO_INICIAL  HABERES  PAGO  ADELANTO  OTRO_PAGO  DESCUENTO  AJUSTE }
enum EmployeePaymentMethod { DEPOSITO_CA  DEPOSITO_CJ  EFECTIVO }

model EmployeeAccountEntry {         // cuenta corriente (inmutable)
  id             Int      @id @default(autoincrement())
  employeeId     Int
  companyId      Int
  date           DateTime @db.Date
  category       EmployeeEntryCategory
  paymentMethod  EmployeePaymentMethod?
  detail         String?  @db.VarChar(191)
  debit          Decimal  @default(0) @db.Decimal(15, 2)   // Debe
  credit         Decimal  @default(0) @db.Decimal(15, 2)   // Haber
  periodYear     Int?
  periodMonth    Int?
  payrollLineId  Int?
  paymentOrderId Int?     @unique                          // pago en efectivo por Tesorería
  reversalOfId   Int?     @unique
  createdById    Int
  createdAt      DateTime @default(now()) @db.DateTime(3)
  @@index([employeeId, date, id])
  @@map("employee_account_entries")
}

enum PayrollRunStatus { DRAFT  CONFIRMED  REVERSED }

model PayrollRun {                   // liquidación del mes
  id          Int      @id @default(autoincrement())
  companyId   Int
  periodYear  Int
  periodMonth Int
  status      PayrollRunStatus @default(DRAFT)
  activeKey   String?  @unique @db.VarChar(20)   // impide dos liquidaciones vivas del mismo mes
  createdById Int
  confirmedById Int?
  confirmedAt DateTime? @db.DateTime(3)
  depositsRegisteredAt DateTime? @db.DateTime(3)
  createdAt   DateTime @default(now()) @db.DateTime(3)
  lines       PayrollRunLine[]
  @@map("payroll_runs")
}

model PayrollRunLine {
  id              Int     @id @default(autoincrement())
  runId           Int
  employeeId      Int
  previousBalance Decimal @db.Decimal(15, 2)
  salary          Decimal @db.Decimal(15, 2)          // Haberes
  netDeposit      Decimal @default(0) @db.Decimal(15, 2)  // neto del recibo → Depósito CA
  judicialDeposit Decimal @default(0) @db.Decimal(15, 2)  // retención → Depósito CJ
  cashAmount      Decimal @default(0) @db.Decimal(15, 2)  // efectivo a pagar (editable)
  @@unique([runId, employeeId])
  @@map("payroll_run_lines")
}
```

- Los datos bancarios del reporte, en V1, son tres campos en `Employee`: `bankName`,
  `bankCbu` y `bankAlias`.
- Saldo = Σ(haber − debe), siempre calculado.
- Los errores se corrigen con una reversa: nunca se edita ni se borra un movimiento.

### V1.5 Cambios en Tesorería

1. Nueva finalidad `SALARY_ADVANCE` («Adelanto de sueldo»). La actual
   `EMPLOYEE_ADVANCE` pasa a llamarse «Fondos a rendir».
2. Al pagar o reversar una orden `SALARY` o `SALARY_ADVANCE`, se registra el débito o
   su reversa en la cuenta del empleado **en la misma transacción**.
3. Que se pueda emitir una orden `SALARY` a un empleado dado de baja, para la
   liquidación final.
4. Filtros por finalidad y por empleado en el listado de órdenes.

### V1.6 Pantallas

- **«Sueldos»** en el menú (ADMIN), con dos pestañas:
  - **Liquidación del mes:** la tabla del punto V1.2-3, con los botones «Confirmar»,
    «Registrar depósitos», «Reporte de depósitos» y «Generar pagos en efectivo»;
  - **Saldos:** todos los empleados, con exportación a Excel.
- En la ficha del empleado se suma la pestaña **«Cuenta corriente»**. Muestra la tabla
  como en la imagen, el sueldo vigente y su historial, los botones para agregar
  movimientos y la exportación a Excel.

### V1.7 Fases de V1 (≈ 4-5 semanas)

| Fase | Alcance | Estimado |
|---|---|---|
| A | Sueldo acordado, cuenta corriente, movimientos sueltos, reversas, pestaña en la ficha y Excel del estado de cuenta | 1,5 sem |
| B | Liquidación del mes, registro de depósitos y reporte de depósitos (PDF y Excel) | 1,5 sem |
| C | Integración con Tesorería: efectivo y adelantos (V1.5) | 1 sem |
| D | Saldos iniciales desde la planilla y Excel de saldos | 0,5 sem |

**Nota legal (recordatorio, §8.1):** desde la Ley 27.802 (marzo de 2026), la
remuneración debe pagarse por banco. Pagar en efectivo la diferencia entre el sueldo
acordado y el neto del recibo puede tener riesgo laboral e impositivo. Conviene
consultarlo con el estudio contable. El sistema no lo impide.

### V1.7.1 Progreso de la fase A (07/12/2026)

- [x] Sueldo acordado con historial (`employee_salaries`, vigencia por fecha, sólo
  se borra el último y queda en el historial del empleado).
- [x] Cuenta corriente inmutable (`employee_account_entries`), con saldo calculado
  y `CHECK` de un solo lado (debe o haber).
- [x] Movimientos sueltos: saldo inicial, haberes, pago, adelanto, otro pago,
  descuento y ajuste. Pago y adelanto piden el medio (depósito en caja de ahorro,
  depósito judicial o efectivo).
- [x] Reversas: movimiento opuesto con fecha de hoy y motivo; no se reversa dos
  veces ni se reversa una reversa (409).
- [x] Pestaña "Cuenta corriente" en la ficha del empleado (sólo ADMIN), con filtro
  por fechas, saldo corrido y totales.
- [x] Excel del estado de cuenta (`GET /employees/:id/account/export`).

Notas de implementación:

- Backend: `src/modules/employees/employee-accounts/`. Toda escritura bloquea la
  fila del empleado (`SELECT ... FOR UPDATE`), como las cajas de Tesorería.
- Migración `20261207120000_add_employee_accounts`. El diff de Prisma también
  proponía crear `equipment_transactions`, que falta en la base de desarrollo;
  se dejó fuera porque no es parte de este cambio.
- Se probó con el ejemplo de la imagen: el saldo final da 2.313,15. Los datos de
  prueba se borraron.
- Pendiente para la fase B: liquidación del mes y registro de depósitos.

### V1.7.2 Progreso de la fase B (07/12/2026)

- [x] Liquidación del mes por empresa (`payroll_runs` y `payroll_run_lines`),
  pantalla «Sueldos» (`/payroll`, sólo ADMIN). Respuesta a V1-c: por empresa.
- [x] Borrador con los empleados activos y el sueldo acordado vigente al último
  día del mes; se editan haberes, neto del recibo y retención alimentaria, y se
  pueden agregar o quitar empleados.
- [x] Efectivo sugerido = saldo anterior + haberes − neto − retención. En
  borrador, el saldo anterior es el saldo actual (V1-b: los adelantos del mes ya
  quedan descontados); al confirmar se congela.
- [x] Confirmar acredita los haberes; registrar depósitos debita la caja de
  ahorro y la cuenta judicial. El neto y la retención se corrigen hasta registrar
  los depósitos.
- [x] Anular reversa todos los movimientos de la liquidación y libera el mes. Los
  movimientos de una liquidación no se reversan sueltos desde la cuenta corriente.
- [x] Reporte de depósitos en PDF y Excel (legajo, CUIL, banco, CBU, alias,
  caja de ahorro, judicial y total).
- [x] Datos de liquidación en la ficha (pestaña Cuenta corriente): banco, CBU,
  alias y la casilla «Tiene retención alimentaria», con expediente o cuenta
  judicial opcional. La liquidación sólo pide la retención a los marcados, y hay
  un Excel de retenciones alimentarias del mes.

Notas de implementación:

- Backend: `src/modules/employees/payroll/`. Migraciones
  `20261207180000_add_payroll_runs` y `20261207200000_add_employee_alimony_retention`
  (otra vez sin `equipment_transactions`).
- `activeKey` (`empresa-año-mes`) impide dos liquidaciones vivas del mismo mes; al
  anular queda en `null`.
- Se probó el ciclo completo por API y en el navegador; los datos de prueba se
  borraron.
- Pendiente para la fase C: pagar el efectivo por Tesorería.

### V1.7.3 Progreso de la fase C (07/12/2026)

- [x] T1: nueva finalidad `SALARY_ADVANCE` («Adelanto de sueldo»);
  `EMPLOYEE_ADVANCE` pasa a mostrarse como «Fondos a rendir».
- [x] T2: pagar una orden `SALARY` o `SALARY_ADVANCE` debita la cuenta del
  empleado («Pago / Efectivo» o «Adelanto / Efectivo») en la misma transacción;
  registrar la devolución en Tesorería reversa ese débito. El movimiento guarda
  `paymentOrderId` y no se reversa desde la cuenta corriente.
- [x] T3: se puede emitir una orden `SALARY` a un empleado dado de baja
  (liquidación final). Los adelantos siguen pidiendo empleado activo.
- [x] T4: `GET /treasury/payment-orders` filtra por finalidad, estado, empleado y
  liquidación; la pantalla de Pagos tiene filtros por tipo y estado.
- [x] «Pagos en efectivo» en Sueldos: una orden «Sueldo» pendiente por empleado,
  con el importe sugerido editable (se puede redondear; el resto queda como
  saldo). Una fila no admite otra orden mientras tenga una pendiente.
- [x] Anular una orden pendiente (`POST /treasury/payment-orders/:id/cancel`).
- [x] Anular la liquidación anula sus órdenes pendientes y se bloquea si hay
  efectivo ya pagado: primero se registra la devolución en Tesorería (T6).
- [x] «Adelanto en efectivo» en la cuenta corriente: emite la orden
  `SALARY_ADVANCE`; se debita al pagarla.

Notas de implementación:

- Migración `20261207220000_add_payroll_cash_payments`:
  `payment_orders.payroll_line_id` y `employee_account_entries.payment_order_id`
  (único).
- El débito lo escribe `employee-account.treasury.ts`, que Tesorería llama dentro
  de su transacción. Orden de bloqueos: caja → orden → empleado. La liquidación
  genera las órdenes con `TreasuryService.issuePaymentOrder` en una sola
  transacción.
- Se probó por API y en el navegador: redondeo, orden duplicada (409), anular
  orden, pagar, devolver, adelanto y su devolución, anular la liquidación con
  efectivo pagado (409) y con órdenes pendientes. Los datos de prueba se borraron.
- Pendiente para la fase D: saldos iniciales desde la planilla y Excel de saldos.

### V1.7.4 Progreso de la fase D (07/12/2026)

- [x] Pestaña «Saldos» en Sueldos: saldo de cada empleado de la empresa a una
  fecha, totales a favor de los empleados y de la empresa, búsqueda, enlace a la
  cuenta corriente y aviso de los activos sin saldo inicial.
- [x] Excel de saldos (`GET /employee-accounts/balances/export`).
- [x] Saldo inicial desde la planilla: se sube el `.xlsx` y se elige la fecha de
  corte (por defecto, fin del mes anterior; responde V1-d). Por cada hoja con
  Fecha, Debe y Haber se suma Σ(haber − debe) hasta el corte, redondeando cada
  importe a centavos, y se busca el empleado por apellido y nombre del título
  («Curbeti Juan Ramon - Alta: …») o por la inicial del nombre de la hoja.
- [x] Vista previa editable antes de guardar: empleado e importe por hoja, con
  avisos (filas sin fecha o posteriores al corte, diferencia de centavos con la
  planilla, empleado ya con saldo inicial o con movimientos, empate de nombres).
  La carga es todo o nada; 409 si alguno ya tiene saldo inicial vigente.
- [x] Importar los netos del recibo desde el PDF «Resumen de Sueldos» del
  estudio contable (adelanta el «Importar netos desde archivo» de V1.3).
  «Importar netos (PDF)» en la liquidación (borrador o confirmada sin
  depósitos): lee legajo, nombre, CUIL y neto de cada fila, busca al empleado
  por CUIL y, si no, por nombre, y avisa si el período, el CUIT de la empresa
  o los totales no coinciden. Los netos quedan como cambios sin guardar para
  revisarlos (`POST /payroll/runs/:id/receipts-preview`, sólo lectura).

Notas de implementación:

- Backend: `employee-balances.controller.ts`, `employee-balances.service.ts`,
  `employee-account.spreadsheet.ts` (lectura y coincidencia, con pruebas) y
  `employee-balances-excel.service.ts`. Sin migraciones.
- PDF: `payroll-receipts.parser.ts` (con pruebas) sobre el texto que extrae
  `pdf-parse` 2.x, y `payroll-receipts.service.ts`. Con el PDF de 11/2026 se
  leen las 9 filas: 8 por CUIL y Osper por nombre; el total da 18.683.353,21,
  igual al del PDF.
- Con la planilla real al 30/11/2026, las 9 hojas coinciden con su empleado; el
  neto es 11.282.172,53 (Ojeda −533.863,24). Mancuello y Romero difieren en un
  centavo de la planilla por el redondeo por ítem. La hoja `Saldo` suma 300.000
  fijos y no se usa (§2.4, P3). Los datos de prueba se borraron.
- La coincidencia por nombre no usa el CUIL porque la planilla no lo tiene. En el
  PDF del estudio sí está, y el de Osper (20-20808173-0) no coincide con el de la
  ficha (20-20808173-2): conviene revisarlo.

### V1.8 Preguntas que quedan para V1

| # | Pregunta | Default |
|---|---|---|
| V1-a | ¿El efectivo se redondea siempre, por ejemplo a miles? | Sugerir el importe exacto y dejar editarlo |
| V1-b | ¿Los adelantos del mes ya están descontados en el saldo anterior? (Así quedaría en este diseño) | Sí (aplicado en la fase B) |
| V1-c | ¿Liquidación por empresa o una sola para todos? | Por empresa (aplicado en la fase B) |
| V1-d | ¿Fecha de corte para el saldo inicial? | Se elige al importar; por defecto, fin del mes anterior (aplicado en la fase D) |

---

## Índice

1. Diagnóstico de la arquitectura actual
2. Análisis de la planilla Excel
3. Especificación funcional
4. Diseño de base de datos
5. Arquitectura backend
6. Arquitectura frontend
7. Integración con Tesorería
8. Investigación externa y consideraciones legales
9. Roadmap de desarrollo
10. Preguntas abiertas y decisiones de negocio
11. Criterios de aceptación
12. Registro de decisiones de arquitectura (ADR)

---

## 1. Diagnóstico de la arquitectura actual

### 1.1 Backend (NestJS 12 + Prisma 7 + MySQL)

- **Módulos por dominio** en `src/modules/*` (controller, service y DTO con
  class-validator). Algunos heredan `BaseService`/`BaseController`; los más nuevos
  (Tesorería) usan servicios propios con transacciones explícitas.
- **Respuestas:** `{ data }`, `{ data, meta }`. No hay un interceptor global de
  formato. `DecimalSerializerInterceptor` convierte `Prisma.Decimal` en texto.
- **Auth:** `JwtAuthGuard` y `RolesGuard` son globales (`APP_GUARD`). Hay **sólo dos
  roles** (`USER`, `ADMIN`) y `User.companyId` es un único valor (por defecto 1). No
  existen permisos finos ni un alcance multiempresa por usuario.
- **Transacciones y concurrencia:** Tesorería ya trae un patrón sólido que conviene
  reutilizar:
  - `prisma.$transaction(..., { isolationLevel: ReadCommitted })`;
  - bloqueo pesimista con `SELECT ... FOR UPDATE`, en orden de id
    (`lockCashBoxes`, `lockPaymentOrder`);
  - **saldos calculados** a partir de los movimientos (`calculateBalance`, con
    `groupBy` sobre `cash_movements`), sin saldos editables;
  - reversas como movimientos nuevos (`reversalOfId`), nunca como borrados.
- **Dinero:** `Decimal(15,2)` en todo Tesorería y en `EquipmentTransaction`.
- **Pruebas:** Jest falla hoy por un error de ESM ajeno a este trabajo. Hay que tenerlo
  en cuenta en la estrategia de pruebas (§9, fase 0).

### 1.2 Empleados

| Elemento | Situación | Impacto en la nómina |
|---|---|---|
| `Employee` | `employeeCode` (legajo), `status` (ACTIVE/SUSPENDED/TERMINATED), `hireDate`, `endDate`, `companyId` **opcional**, categoría y puesto obligatorios | Sirve como base. `companyId` nulo impide asignar el empleado a una liquidación por empresa: hay que exigirlo para quien liquide. |
| `Person` | DNI, CUIL, domicilio | Sirven para el reporte bancario y los recibos de Tesorería. |
| `EmployeeCategory` / `EmployeePosition` | Catálogos de nombre y código, **sin importes** | Correcto: el sueldo debe ser individual y no depender de la categoría. |
| `EmployeeTermination` | Baja con motivo y fecha efectiva | Sirve para elegir a quién liquidar y para la liquidación final. |
| `EmployeeVacation`, `EmployeeIncident` | Vacaciones y licencias (con marca `paidLeave`) | Datos informativos. La liquidación legal la hace un tercero (§8). |
| Datos bancarios | **No existen** (ningún campo de CBU, alias o banco) | Hay que agregarlos y tratarlos como datos sensibles. |
| Sueldos | **No existe nada** | Es un módulo nuevo. |

### 1.3 Tesorería (`src/modules/treasury`, `/treasury`)

- **Cajas** (`CashBox`): principal o secundaria, con responsable (usuario) y custodio
  (empleado), apertura, cierre con arqueo (`CashBoxClosure`) y saldo **calculado**.
- **Movimientos** (`CashMovement`): INCOME, EXPENSE, TRANSFER_IN/OUT, OPENING_BALANCE y
  ADJUSTMENT, cada uno con recibo numerado (`CashReceipt`) y comprobantes
  (`CashDocument`). La reversa es un movimiento opuesto con `reversalOfId`.
- **Órdenes de pago** (`PaymentOrder`): DRAFT, PENDING, PAID, REVERSED y CANCELLED, con
  beneficiario empresa **o** empleado (`payeeEmployeeId`) y finalidad
  (`CashPaymentPurpose`: EXPENSE, EMPLOYEE_ADVANCE, **SALARY**, OTHER). Al pagarse
  generan un único `CashMovement` EXPENSE (`paymentOrderId @unique`), y al reversarse,
  un INCOME. Los movimientos manuales **no** admiten SALARY ni EMPLOYEE_ADVANCE: esas
  finalidades sólo entran por orden de pago. Ya funciona como punto de integración.
- **Rendiciones** (`CashRendition`): `EMPLOYEE_ADVANCE` en Tesorería significa
  **fondos entregados para rendir gastos**, no un adelanto de sueldo. Es una
  ambigüedad importante (§7.2).
- **Exportación:** `CashMovementsExcelService` (ExcelJS, con encabezado, saldo corrido,
  formato de moneda y fila congelada) y recibos PDF sobre plantilla (`pdf-lib`,
  `assets/template_recibo_caja.pdf`).
- **Limitaciones para la nómina:**
  1. `createPaymentOrder` exige que el empleado esté **ACTIVE**, así que no se le puede
     pagar la liquidación final a quien ya fue dado de baja.
  2. `findPaymentOrders` devuelve las últimas 200 órdenes, sin filtros.
  3. No hay idempotencia: si se reintenta un pedido, se crea otra orden.
  4. No hay entidad bancaria: Tesorería maneja sólo efectivo.

### 1.4 Reportes, Excel y PDF

Hay dos mecanismos:

1. **Genérico** (`src/reports`): `ReportStrategy` arma un `ReportContext` y los
   formateadores lo convierten en xlsx, pdf, csv o docx, a través de
   `POST /reports/generate`. El formateador XLSX es básico y el **PDF también**: usa
   texto encadenado, sin tabla real, totales ni paginación. Además, el controlador
   **no tiene `@Roles`**, así que cualquier usuario autenticado puede generar
   cualquier reporte.
2. **Servicios dedicados** (`CashMovementsExcelService`, `CashReceiptPdfService`): dan
   un resultado profesional (encabezado, totales, filtros, formato y orientación de
   página).

**Recomendación:** seguir el patrón de **servicios dedicados**, extrayendo helpers
comunes de ExcelJS (formato de moneda y fecha, encabezado, totales) a
`src/reports/excel/` para no duplicarlos. No conviene usar el endpoint genérico para
datos de sueldos, porque no restringe por rol.

### 1.5 Auditoría

- `HistoryLog` es la línea de tiempo por empleado, empresa o equipo, con `type`
  (enum), `metadata` (JSON en texto) y borrado lógico.
- `DocumentAuditLog` cubre sólo los borrados lógicos de archivos.
- Tesorería audita en sus propias filas (`createdById`, `approvedById`,
  `reversedById` y fechas).
- **No hay una tabla genérica de auditoría con el antes y el después.**

### 1.6 Frontend (Next.js 16)

- App Router: `app/employees/[id]/` con pestañas (Detalle, Editar, Historial,
  Documentos y Vacaciones) definidas en `layout.tsx`.
- `/treasury` es un espacio de trabajo con pestañas (Cajas, Transferencias, Pagos y
  Rendiciones), diálogos y `formatMoney` en `treasury-ui.tsx`.
- Servicios en `lib/api/*` y hooks de TanStack Query en `lib/hooks/*`.
- Menú en `lib/navigation.ts`, filtrable por `roles`. `proxy.ts` restringe por ruta
  (`adminRoutes`).
- Componentes: shadcn/ui, `data-table-v2`, `report-export-menu`, `form-dialog`,
  `alert-dialog`.

### 1.7 Lo que no se pudo verificar

La consulta de sólo lectura a la base (`scripts/db-query.ts`) no logró abrir la
transacción a tiempo, así que **no verifiqué** cuántos empleados activos hay por
empresa. Lo confirmo cuando la base responda.

---

## 2. Análisis de la planilla Excel

### 2.1 Estructura

- **9 hojas**, una por empleado (todos choferes, según la hoja `Saldo`). Cada una
  tiene el título «Nombre - Alta: dd/mm/aaaa» y estas columnas:
  `ID | Fecha | Categoría | M.Pago | Detalle | Debe | Haber | Saldo`.
- `Saldo` usa la fórmula `=(H anterior + Haber) − Debe`, copiada hacia abajo hasta la
  fila ~2640. En total hay unas 3.600 filas útiles, desde 2011.
- **Hoja `Saldo`:** toma el saldo de cada empleado con referencias fijas a la celda
  (`'Hoja'!H1500` o `H1501`). La columna E suma **300.000 fijos** a todos (§2.4).
- **Hoja `README`:** sólo tiene anchos de columna y las listas de categorías, medios de
  pago y detalles.

### 2.2 Convención de signos

- **Haber** (crédito) significa que la empresa le debe al empleado: haberes, gastos
  reintegrados, otros pagos y SAC.
- **Debe** (débito) significa que la empresa pagó o descontó: depósitos, adelantos,
  efectivo y descuentos.
- **Saldo positivo** quiere decir que la empresa le debe al empleado; **negativo**,
  que el empleado le debe a la empresa.

El sistema debe respetar esta convención, porque es la que el negocio ya entiende.

### 2.3 Flujo mensual observado (2026)

| Momento | Movimiento | Categoría / M.Pago | Ejemplo |
|---|---|---|---|
| Día ~16-22 | Adelanto quincenal fijo | Adelanto / Depósito CA | Débito de 300.000 |
| Fin de mes | Reintegro de gastos de viaje | Gastos («Playa + Peaje») | Crédito de 140.000 a 312.000 |
| Fin de mes | **Haberes del período** (monto **variable**) | Haberes («2026-10») | Crédito de 1,5 M a 3,2 M |
| Fin de mes | Otros pagos | Otro Pago («Asig. Ext. No Rem.», «Bono No Rem», «Psicofísico», «Ajuste Sueldo») | Crédito de 18.000 a 314.000 |
| Día ~8 del mes siguiente | Pago del saldo | Pago / Depósito CA | Débito por casi todo el saldo |
| Junio y diciembre | SAC | SAC - Aguinaldo + Pago | Crédito y débito por el mismo monto |
| Caso puntual | Retención judicial por alimentos | Pago / **Depósito CJ** («Ret. Alimentos») | Débito |
| Caso puntual | Pago en efectivo del remanente | Pago / Efectivo | Débito |

Conclusiones:

1. **«Haberes» no es un sueldo fijo.** Varía mucho de un mes a otro, lo que es
   coherente con choferes bajo el CCT 40/89 (adicionales, horas, kilómetros y
   viáticos). El monto parece venir **de la liquidación formal que hace el estudio
   contable** (el neto del recibo) y se carga ya calculado. **Hay que confirmarlo
   (P1).**
2. **El adelanto se descuenta una sola vez, en el momento en que se entrega.** El
   saldo corrido lo compensa con los haberes de fin de mes y no se vuelve a restar en
   la liquidación. Así se evita el doble descuento.
3. **Préstamos en cuotas:** una de las hojas tiene, aparte (columnas J a M), una tabla
   de un «Adelanto» grande (2,5 M) pagadero en 9 cuotas (C1 a C9). Las cuotas se
   cargan en el libro como «O. Desc - Adelanto 9/4/25». Parece que la entrega original
   **no** se debitó en el libro: se lleva por fuera. Son dos modelos distintos de
   adelanto (§3.5).
4. **Noviembre de 2026 cambia el esquema:** a todos se les depositaron **1.210.000
   fijos** el 05/11 y quedaron saldos de entre 1,3 y 1,7 M a favor del empleado. Parece
   el nuevo régimen («depósito fijo en banco y el resto en efectivo»), y coincide con
   el ejemplo del pedido. **Hay que confirmarlo (P2)**, por el punto legal de §8.1.
5. **Depósito CJ:** la retención por alimentos se deposita en una cuenta judicial. Es
   una deducción **legal** que pertenece a la liquidación formal.

### 2.4 Inconsistencias y limitaciones detectadas

| # | Problema | Riesgo | Cómo lo resuelve el sistema |
|---|---|---|---|
| 1 | Importes con 3 o 4 decimales (por ejemplo, 6538,483 o 1351522,0635) y saldos con error de coma flotante (1668173,840999999) | Diferencias de centavos que se acumulan | `Decimal(15,2)` y redondeo documentado |
| 2 | Fechas fuera de orden: entre 2 y 74 saltos por hoja (por ejemplo, el SAC del 02/07 cargado después de un pago del 08/07) | El saldo «a la fecha» no es confiable | El libro ordena por fecha efectiva e id, y el saldo corrido se calcula |
| 3 | Filas futuras precargadas sin fecha (adelanto de 300.000, haberes «2026-11» vacíos) | Saldos que no reflejan la realidad | Los movimientos sólo existen al registrarse; lo planificado es otra entidad |
| 4 | La hoja `Saldo` apunta a celdas fijas (`H1500` / `H1501`) y suma 300.000 a mano | Saldos incorrectos si cambia la cantidad de filas; regla desconocida | Saldo consultado por API, sin fórmulas (**P3**) |
| 5 | Texto libre inconsistente («Adenlanto», «Exedente», «Exendente», «O. Pagos -», «O. Pagos - ») | No se puede totalizar por concepto | Catálogo de conceptos configurable |
| 6 | En las filas viejas, la categoría está vacía y el medio de pago aparece en «Detalle» | Pérdida de clasificación | Tipo de movimiento obligatorio y migración con mapeo |
| 7 | Tablas de cuotas fuera del libro | No se puede auditar cuánto se debe del préstamo | Plan de descuentos con cuotas vinculadas a los movimientos |
| 8 | Una fila con Debe y Haber iguales («Plus Efectivo») | Ambiguo | Dos movimientos explícitos |
| 9 | Sin autor ni fecha de carga; las filas se pueden editar o borrar | Sin trazabilidad | Libro inmutable con usuario, fecha y reversas |
| 10 | Nada vincula los pagos con la caja ni con el banco | El efectivo no se concilia | Integración con Tesorería y lotes de pago bancario |

### 2.5 Conceptos de negocio identificados

| Concepto | Signo | Origen | Propuesta |
|---|---|---|---|
| Haberes (neto del recibo) | Crédito | Liquidación formal externa | Concepto `HABERES_NETO`, cargado o importado por período |
| SAC | Crédito | Liquidación formal | Concepto `SAC` (junio y diciembre) |
| Gastos «Playa + Peaje» | Crédito | Reintegro de gastos de viaje | Concepto `REINTEGRO_GASTOS` (¿viene de las rendiciones de Tesorería? **P6**) |
| Otros pagos (bonos no remunerativos, asignaciones extraordinarias, psicofísico, ajustes, remitos, viajes) | Crédito | Decisión interna | Conceptos configurables, fijos o variables |
| Adelanto (CA / efectivo) | Débito | Entrega | `EmployeeAdvance`, que se debita en la entrega |
| Préstamo en cuotas | Débito por cuota | Entrega aparte | `DeductionPlan` con cuotas |
| Exceso de celular, otros descuentos | Débito | Decisión interna | Descuentos configurables |
| Retención por alimentos (CJ) | Débito | Legal / judicial | Concepto propio; se paga a la cuenta judicial |
| Pago por depósito | Débito | Banco | Ítem de lote bancario confirmado |
| Pago en efectivo | Débito | Caja | Orden de pago de Tesorería pagada |

---

## 3. Especificación funcional

### 3.1 Posicionamiento: qué es y qué no es el módulo

El módulo es una **gestión interna de remuneraciones acordadas, cuentas corrientes y
pagos al personal**.

- **No reemplaza** la liquidación legal (recibo de sueldo, aportes y contribuciones,
  Libro de Sueldos Digital y F.931). Esa liquidación la sigue haciendo el estudio
  contable o el sistema que use la empresa.
- El sistema **toma** el neto de esa liquidación como un concepto más y gestiona lo que
  la planilla gestiona hoy: lo acordado individualmente, los adelantos, los descuentos,
  los saldos y los pagos.
- La interfaz y los reportes lo aclaran con una leyenda como: «Liquidación interna —
  no constituye recibo de haberes».

Separación de responsabilidades:

| Capa | Ejemplo | ¿Lo hace SAE? |
|---|---|---|
| 1. Gestión general | Libro por empleado, pagos, reportes, auditoría | **Sí** |
| 2. Reglas propias de la empresa | Sueldo acordado individual, bonos, adelantos quincenales, descuento de celular, reparto banco/efectivo | **Sí**, configurable |
| 3. Cálculo legal | Básico de convenio, aportes (jubilación, obra social, PAMI, sindicato), ganancias, SAC legal, vacaciones, indemnizaciones | **No**: se importa o se carga el resultado (§8) |
| 4. Reglas de convenio (CCT 40/89) | Viáticos de comida y pernocte, adicionales, escalas | **No** en el MVP. Se puede evaluar más adelante con validación profesional |

### 3.2 Perfil de remuneración

- **Versionado por vigencia.** Cada cambio crea una versión nueva
  (`effectiveFrom`) y la anterior queda cerrada (`effectiveTo`). Las versiones no se
  editan; si hay que corregir una, se crea otra con el motivo.
- Cada versión tiene:
  - **monto acordado de referencia** (opcional, porque en la planilla los haberes
    vienen calculados);
  - **conceptos recurrentes** (por ejemplo, «Bono No Rem 225.000» todos los meses);
  - **regla de reparto entre banco y remanente**: depósito fijo, todo por banco o
    neto del recibo por banco (**P2**);
  - **cuenta bancaria** a usar.
- La liquidación de un período usa la versión vigente el **último día del período** y
  guarda en cada línea **una copia** de la versión usada. Si después cambia el perfil,
  las liquidaciones confirmadas no se modifican.

### 3.3 Liquidación mensual (ciclo de vida)

```
BORRADOR ──calcular/editar──▶ BORRADOR ──confirmar──▶ CONFIRMADA ──▶ (lotes de pago)
    │                                                     │
    └──descartar (sin efectos)                            └──reversar (sólo ADMIN, con motivo):
                                                             contraasientos y nueva revisión
```

1. Se elige la empresa y el período (mes y año). Si ya hay una liquidación no
   reversada de ese período, se avisa y no se permite crear otra.
2. **Elegibles:** empleados de la empresa con alta anterior al fin del período y sin
   baja anterior a su inicio. Se señala a quien ingresó o egresó dentro del período, y
   a los suspendidos (**P8**).
3. Para cada empleado se arma una **línea** con:
   - los conceptos recurrentes del perfil;
   - las **cuotas programadas** de los planes de descuento de ese período;
   - los descuentos sueltos asignados a ese período;
   - los conceptos variables que se cargan a mano o se importan de un archivo (el neto
     de haberes, los gastos y los bonos del mes).
4. **Vista previa** por empleado:
   ```
   saldo anterior (libro al momento)         S   ← ya incluye los adelantos entregados
   + haberes y otros créditos del período    C
   − descuentos del período                  D
   = a pagar                                 P = S + C − D
   depósito bancario                         B = regla del perfil, con P como tope
   remanente                                 R = P − B   (efectivo u otro medio, §8.1)
   ```
   Ejemplo del pedido: sueldo 1.200.000, adicional 100.000 y adelanto previo de 50.000
   (ya debitado, así que S = −50.000). Queda P = 1.250.000; con B = 900.000, el
   remanente es R = 350.000.
5. Hay advertencias que no bloquean: falta el perfil, falta la cuenta bancaria, P es
   negativo (el empleado queda debiendo), hay variación fuerte respecto del mes
   anterior o el empleado tiene baja dentro del período.
6. **Confirmar** (en una sola transacción y con idempotencia):
   - genera en el libro los créditos (C) y los débitos (D), uno por concepto y con
     referencia a la línea;
   - marca las cuotas como aplicadas;
   - congela los importes y cambia el estado a `CONFIRMED`;
   - registra la auditoría.

   Confirmar **no** genera pagos: B y R son **importes sugeridos** para los lotes.
7. **Correcciones después de confirmar:**
   - un **ajuste** (movimiento nuevo con motivo y vínculo a la liquidación);
   - o una **reversa total**: contraasiento de cada movimiento, la liquidación pasa a
     `REVERSED` y se puede crear la revisión 2.

   Sólo se puede reversar si no hay pagos confirmados del período sin reversar.

### 3.4 Cuenta corriente del empleado

- **Libro cronológico inmutable.** Cada movimiento tiene fecha de registro, fecha
  efectiva, tipo, concepto, descripción, importe con signo (más es crédito, menos es
  débito), período asociado, origen (liquidación, adelanto, descuento, lote bancario u
  orden de pago de Tesorería), referencia o comprobante, usuario, fecha de creación y
  observaciones.
- **Saldo** = suma de los importes, calculada siempre. El saldo corrido se calcula al
  consultar (con una función de ventana de MySQL 8, o en memoria por página) y nunca
  se guarda en cada fila.
- **Estado de cuenta por rango:** saldo inicial (la suma anterior a la fecha de
  inicio), créditos, débitos, saldo final y detalle.
- **Correcciones:** sólo por reversa (`reversalOfId`) o por ajuste. Nunca hay
  `UPDATE` ni `DELETE` sobre los importes.
- **Saldo inicial de la migración:** un movimiento `OPENING_BALANCE` por empleado a la
  fecha de corte, con la planilla original adjunta (§9, fase 8).

### 3.5 Adelantos

Hay dos modalidades, porque la planilla muestra las dos:

| Modalidad | En el libro | Liquidación | Caso |
|---|---|---|---|
| **Adelanto simple** (por defecto) | **Débito en la entrega** | No vuelve a descontar: el saldo ya lo incluye | Adelanto quincenal de 300.000 |
| **Préstamo o adelanto en cuotas** | La entrega **no** pasa por la cuenta corriente: queda en el plan. Cada cuota es un débito cuando se aplica | Aplica la cuota del período | 2,5 M en 9 cuotas |

- **Estados del adelanto simple:** `PENDING_PAYMENT` (orden de pago emitida) →
  `DELIVERED` (débito registrado) → `REVERSED`. «Pendiente / parcialmente cancelado /
  cancelado» se deduce del saldo de la cuenta: el adelanto simple no tiene un saldo
  propio que pueda desincronizarse.
- **Estados del préstamo:** `ACTIVE`, `PARTIALLY_SETTLED` (hay cuotas aplicadas),
  `SETTLED` y `CANCELLED`. El saldo pendiente es el capital menos las cuotas
  aplicadas, y se calcula.
- **Cómo se evita el doble descuento:**
  - el adelanto simple genera **un solo** movimiento (una restricción única sobre el
    origen);
  - cada cuota tiene a lo sumo un movimiento aplicado (`ledgerEntryId @unique`);
  - la liquidación nunca «descuenta adelantos»: sólo aplica cuotas programadas.
- **Medio de entrega:**
  - **Efectivo:** orden de pago de Tesorería con finalidad nueva `SALARY_ADVANCE`. El
    débito en el libro se genera **al pagarse** la orden, dentro de la misma
    transacción.
  - **Transferencia:** se registra con su referencia bancaria, de la misma forma que un
    lote bancario de un solo ítem.
- **Límite legal:** el art. 130 de la LCT fija un tope para los adelantos (§8.2).
  Propongo una advertencia configurable, no un bloqueo.

### 3.6 Descuentos

Cada descuento declara su **efecto** de forma explícita, para no duplicar movimientos:

| Efecto | Qué hace | Ejemplo |
|---|---|---|
| `PAYROLL` | Se aplica en la liquidación del período indicado y reduce lo que se paga | Exceso de celular, cuota de préstamo |
| `IMMEDIATE` | Débito inmediato en la cuenta, sin pasar por la liquidación | Ajuste administrativo, herramienta perdida |
| `SETTLEMENT` | Registra que el empleado **devolvió** dinero (un ingreso a caja o banco): crédito en la cuenta vinculado al ingreso en Tesorería | Devolución en efectivo de un adelanto |

- Admite **cuotas** (`DeductionPlan` con N cuotas y un período de inicio),
  recurrentes sin fin (por ejemplo, el seguro de celular) y un **tope por período**
  como advertencia (art. 133 de la LCT, §8.2).
- Estados de la cuota: `SCHEDULED`, `APPLIED`, `SKIPPED` (con motivo) y `CANCELLED`.
  Ninguna se aplica sola si no tiene período asignado.

### 3.7 Depósitos bancarios

- Desde una liquidación confirmada se genera un **lote bancario** con un ítem por
  empleado, cuyo importe sugerido es B (se puede ajustar antes de emitir).
- Estados del lote y de cada ítem, bien separados:

  | Estado | Significado | Efecto en el libro |
  |---|---|---|
  | `SCHEDULED` | Generado | Ninguno |
  | `REPORTED` | Se emitió el PDF o el Excel (queda registro de quién y cuándo) | Ninguno |
  | `EXECUTED` | El usuario cargó la fecha y la referencia de la transferencia | **Débito** (**P9**) |
  | `CONFIRMED` | Verificado contra el extracto bancario | Ninguno; sólo se registra |
  | `FAILED` / `CANCELLED` | Rechazado o anulado | Si ya estaba EXECUTED, se reversa el débito |

- El reporte muestra: empleado, CUIL, banco, CBU o alias (enmascarado, salvo que se
  tenga permiso), período, importe y observaciones. Incluye filtros por empresa,
  período y medio, totales, cantidad de empleados y una sección «Datos bancarios
  faltantes», además de la opción de exportar sólo los empleados aptos para
  transferencia.
- **Recomiendo crear la entidad de lote**, porque es la que permite distinguir
  «reportado», «ejecutado» y «confirmado», y evita pagar dos veces.

### 3.8 Pagos del remanente por Tesorería (sujeto a §8.1)

Ver §7.

---

## 4. Diseño de base de datos (propuesta, sin migrar)

Convenciones: `Decimal(15,2)`, `DateTime(3)`, `@map` en snake_case, `createdById` y
**no** usar `deletedAt` en las tablas financieras (son inmutables).

```prisma
// ── Catálogo de conceptos ──────────────────────────────────────────────
enum PayrollConceptKind { EARNING  DEDUCTION  REIMBURSEMENT  INFORMATIVE }

model PayrollConcept {
  code          String  @id @db.VarChar(50)      // HABERES_NETO, SAC, BONO_NO_REM...
  name          String  @db.VarChar(100)
  kind          PayrollConceptKind
  isRemunerative Boolean? // sólo informativo; no se calcula nada legal con esto
  isActive      Boolean @default(true)
  sortOrder     Int     @default(0)
  createdAt     DateTime @default(now()) @db.DateTime(3)
  @@map("payroll_concepts")
}

// ── Datos bancarios (sensibles) ────────────────────────────────────────
model EmployeeBankAccount {
  id          Int      @id @default(autoincrement())
  employeeId  Int
  bankName    String   @db.VarChar(100)
  accountType String?  @db.VarChar(20)          // CA / CC / CUENTA_SUELDO
  cbu         String?  @db.Char(22)
  alias       String?  @db.VarChar(40)
  holderCuil  String?  @db.VarChar(13)
  isPrimary   Boolean  @default(true)
  validFrom   DateTime @db.Date
  validTo     DateTime? @db.Date                 // se cierra, no se borra
  createdById Int
  createdAt   DateTime @default(now()) @db.DateTime(3)
  @@index([employeeId, validTo])
  @@map("employee_bank_accounts")
}

// ── Perfil de remuneración versionado ──────────────────────────────────
enum BankSplitMode { FULL_BALANCE  FIXED_AMOUNT  CONCEPT_AMOUNT  NONE }

model EmployeeCompensation {
  id               Int      @id @default(autoincrement())
  employeeId       Int
  effectiveFrom    DateTime @db.Date
  effectiveTo      DateTime? @db.Date
  agreedAmount     Decimal? @db.Decimal(15, 2)  // referencia acordada
  bankSplitMode    BankSplitMode @default(FULL_BALANCE)
  bankFixedAmount  Decimal? @db.Decimal(15, 2)
  bankConceptCode  String?  @db.VarChar(50)     // p. ej. HABERES_NETO
  bankAccountId    Int?
  reason           String   @db.VarChar(191)
  createdById      Int
  createdAt        DateTime @default(now()) @db.DateTime(3)
  items            EmployeeCompensationItem[]
  @@unique([employeeId, effectiveFrom])
  @@index([employeeId, effectiveTo])
  @@map("employee_compensations")
}

model EmployeeCompensationItem {
  id             Int     @id @default(autoincrement())
  compensationId Int
  conceptCode    String  @db.VarChar(50)
  amount         Decimal @db.Decimal(15, 2)     // con signo según el concepto
  description    String? @db.VarChar(191)
  @@unique([compensationId, conceptCode])
  @@map("employee_compensation_items")
}

// ── Libro (cuenta corriente) ───────────────────────────────────────────
enum EmployeeLedgerEntryType {
  OPENING_BALANCE  PAYROLL_EARNING  PAYROLL_DEDUCTION  ADVANCE
  DEDUCTION  SETTLEMENT  BANK_PAYMENT  CASH_PAYMENT  ADJUSTMENT  REVERSAL
}

model EmployeeLedgerEntry {
  id            Int      @id @default(autoincrement())
  employeeId    Int
  companyId     Int                                  // desnormalizado, para filtrar y aislar
  type          EmployeeLedgerEntryType
  conceptCode   String?  @db.VarChar(50)
  amount        Decimal  @db.Decimal(15, 2)          // + crédito (la empresa debe), − débito
  effectiveDate DateTime @db.Date
  periodYear    Int?
  periodMonth   Int?
  description   String   @db.VarChar(191)
  reference     String?  @db.VarChar(80)
  notes         String?  @db.Text
  // Origen: exactamente uno (se valida en el servicio)
  sourceType    String   @db.VarChar(30)             // PAYROLL_LINE_ITEM | ADVANCE | INSTALLMENT | BANK_ITEM | PAYMENT_ORDER | MANUAL | MIGRATION
  sourceId      Int?
  payrollRunId  Int?
  paymentOrderId Int?                                // vínculo con Tesorería
  reversalOfId  Int?     @unique                     // una sola reversa por movimiento
  createdById   Int
  createdAt     DateTime @default(now()) @db.DateTime(3)

  @@unique([sourceType, sourceId, type])             // idempotencia: un movimiento por origen
  @@index([employeeId, effectiveDate, id])
  @@index([companyId, effectiveDate])
  @@index([payrollRunId])
  @@index([paymentOrderId])
  @@map("employee_ledger_entries")
}

// ── Adelantos y descuentos ─────────────────────────────────────────────
enum AdvanceMethod { CASH  BANK_TRANSFER }
enum AdvanceStatus { PENDING_PAYMENT  DELIVERED  REVERSED  CANCELLED }

model EmployeeAdvance {
  id             Int      @id @default(autoincrement())
  employeeId     Int
  companyId      Int
  date           DateTime @db.Date
  amount         Decimal  @db.Decimal(15, 2)
  method         AdvanceMethod
  status         AdvanceStatus
  reason         String   @db.VarChar(191)
  bankReference  String?  @db.VarChar(80)
  paymentOrderId Int?     @unique                     // efectivo, por Tesorería
  idempotencyKey String?  @unique @db.VarChar(64)
  createdById    Int
  createdAt      DateTime @default(now()) @db.DateTime(3)
  @@index([employeeId, date])
  @@map("employee_advances")
}

enum DeductionEffect { PAYROLL  IMMEDIATE  SETTLEMENT }
enum DeductionPlanStatus { ACTIVE  PARTIALLY_SETTLED  SETTLED  CANCELLED }
enum InstallmentStatus { SCHEDULED  APPLIED  SKIPPED  CANCELLED }

model DeductionPlan {
  id            Int      @id @default(autoincrement())
  employeeId    Int
  companyId     Int
  conceptCode   String   @db.VarChar(50)
  effect        DeductionEffect
  description   String   @db.VarChar(191)
  principal     Decimal? @db.Decimal(15, 2)          // préstamo; nulo si es recurrente sin fin
  status        DeductionPlanStatus @default(ACTIVE)
  createdById   Int
  createdAt     DateTime @default(now()) @db.DateTime(3)
  installments  DeductionInstallment[]
  @@index([employeeId, status])
  @@map("deduction_plans")
}

model DeductionInstallment {
  id            Int      @id @default(autoincrement())
  planId        Int
  number        Int
  periodYear    Int
  periodMonth   Int
  amount        Decimal  @db.Decimal(15, 2)
  status        InstallmentStatus @default(SCHEDULED)
  ledgerEntryId Int?     @unique                      // a lo sumo una aplicación
  skipReason    String?  @db.VarChar(191)
  @@unique([planId, number])
  @@index([periodYear, periodMonth, status])
  @@map("deduction_installments")
}

// ── Liquidación ────────────────────────────────────────────────────────
enum PayrollRunStatus { DRAFT  CONFIRMED  REVERSED  DISCARDED }

model PayrollRun {
  id            Int      @id @default(autoincrement())
  companyId     Int
  periodYear    Int
  periodMonth   Int
  revision      Int      @default(1)
  status        PayrollRunStatus @default(DRAFT)
  activeKey     String?  @unique @db.VarChar(20)    // "empresa-año-mes" mientras no esté reversada ni descartada
  version       Int      @default(0)                // bloqueo optimista de la edición
  createdById   Int
  confirmedById Int?
  confirmedAt   DateTime? @db.DateTime(3)
  reversedById  Int?
  reversedAt    DateTime? @db.DateTime(3)
  reversalReason String? @db.VarChar(191)
  confirmIdempotencyKey String? @unique @db.VarChar(64)
  createdAt     DateTime @default(now()) @db.DateTime(3)
  lines         PayrollRunLine[]
  @@unique([companyId, periodYear, periodMonth, revision])
  @@map("payroll_runs")
}

model PayrollRunLine {
  id                 Int     @id @default(autoincrement())
  runId              Int
  employeeId         Int
  compensationId     Int?                             // versión usada
  compensationSnapshot Json?                          // copia congelada
  openingBalance     Decimal @db.Decimal(15, 2)       // S, congelado al confirmar
  totalCredits       Decimal @db.Decimal(15, 2)       // C
  totalDebits        Decimal @db.Decimal(15, 2)       // D
  payable            Decimal @db.Decimal(15, 2)       // P
  suggestedBank      Decimal @db.Decimal(15, 2)       // B
  suggestedRemainder Decimal @db.Decimal(15, 2)       // R
  warnings           Json?
  items              PayrollRunLineItem[]
  @@unique([runId, employeeId])
  @@map("payroll_run_lines")
}

model PayrollRunLineItem {
  id            Int     @id @default(autoincrement())
  lineId        Int
  conceptCode   String  @db.VarChar(50)
  description   String? @db.VarChar(191)
  amount        Decimal @db.Decimal(15, 2)            // con signo
  source        String  @db.VarChar(20)               // PROFILE | MANUAL | IMPORT | INSTALLMENT
  installmentId Int?    @unique
  @@index([lineId])
  @@map("payroll_run_line_items")
}

// ── Lotes de pago ──────────────────────────────────────────────────────
enum PaymentBatchKind { BANK  CASH }
enum PaymentItemStatus { SCHEDULED  REPORTED  EXECUTED  CONFIRMED  FAILED  CANCELLED }

model PayrollPaymentBatch {
  id            Int      @id @default(autoincrement())
  companyId     Int
  runId         Int?                                  // nulo: lote fuera de liquidación (adelantos)
  kind          PaymentBatchKind
  number        String   @unique @db.VarChar(50)
  idempotencyKey String? @unique @db.VarChar(64)
  createdById   Int
  createdAt     DateTime @default(now()) @db.DateTime(3)
  reportedAt    DateTime? @db.DateTime(3)
  items         PayrollPaymentItem[]
  @@index([runId])
  @@map("payroll_payment_batches")
}

model PayrollPaymentItem {
  id             Int     @id @default(autoincrement())
  batchId        Int
  employeeId     Int
  amount         Decimal @db.Decimal(15, 2)
  status         PaymentItemStatus @default(SCHEDULED)
  bankSnapshot   Json?                                // banco, CBU y alias al generar el lote
  executedAt     DateTime? @db.Date
  bankReference  String? @db.VarChar(80)
  paymentOrderId Int?    @unique                      // lote de efectivo → orden de Tesorería
  notes          String? @db.VarChar(191)
  @@unique([batchId, employeeId])
  @@map("payroll_payment_items")
}
```

**Historial y consistencia**

- Las restricciones únicas son la base de la **idempotencia**:
  - `(sourceType, sourceId, type)` en el libro;
  - `paymentOrderId @unique`;
  - `ledgerEntryId @unique` en las cuotas;
  - `activeKey` para tener una sola liquidación viva por período. MySQL admite varios
    `NULL` en un índice único, así que al reversar o descartar se pone en `NULL`.
- **Caché de saldo:** con el volumen actual (decenas de empleados y algunos miles de
  movimientos), `SUM(amount)` por `employeeId` con el índice
  `(employeeId, effectiveDate, id)` alcanza, igual que el saldo de las cajas en
  Tesorería. **No propongo una tabla de saldos.** Si algún día hiciera falta, sería
  una tabla `employee_accounts(balance, lastEntryId)` que se actualiza **dentro de la
  misma transacción** que inserta el movimiento, con bloqueo de la fila. También
  serviría como fila de bloqueo por empleado. Se podría verificar con un job que
  compare la caché contra la suma real.
- **Serialización por empleado:** cada operación que afecta el saldo de un empleado
  bloquea `SELECT id FROM employees WHERE id IN (...) ORDER BY id FOR UPDATE`, siguiendo
  el patrón de `lockCashBoxes`.
- **Cambios en tablas existentes (mínimos):**
  - `CashPaymentPurpose` suma `SALARY_ADVANCE`;
  - en `HistoryType` se agregan `COMPENSATION_CHANGED`, `PAYROLL_CONFIRMED`,
    `PAYROLL_REVERSED`, `EMPLOYEE_ADVANCE`, `EMPLOYEE_DEDUCTION` y
    `EMPLOYEE_PAYMENT`;
  - `Employee.companyId` pasa a ser obligatorio sólo en la validación al liquidar, sin
    cambiar el esquema.

**Redondeo:** se calcula siempre con `Prisma.Decimal` y se redondea a 2 decimales con
`ROUND_HALF_UP` **en cada ítem**. Los totales se obtienen sumando ítems ya
redondeados, nunca recalculando. Los importes que llegan con más decimales (de la
migración o de una importación) se redondean y el redondeo queda registrado.

---

## 5. Arquitectura backend

### 5.1 Módulos

```
src/modules/payroll/
  payroll.module.ts
  concepts/          PayrollConceptsController / Service          (catálogo)
  compensation/      CompensationController / Service             (perfiles versionados, cuentas bancarias)
  ledger/            EmployeeLedgerService  (único que escribe movimientos), EmployeeLedgerController
  advances/          AdvancesController / Service
  deductions/        DeductionsController / Service
  runs/              PayrollRunsController / Service, payroll-calculator.ts (funciones puras)
  payments/          PaymentBatchesController / Service
  reports/           PayrollExcelService, BankDepositPdfService
```

- `EmployeeLedgerService.post(tx, entries[])` es la **única puerta** para escribir el
  libro: valida el origen, bloquea a los empleados, inserta y devuelve los saldos.
- `payroll-calculator.ts` reúne las funciones **puras** (`computeLine`, `splitBank`,
  `applyInstallments`), que reciben y devuelven `Decimal`. Es lo primero que se prueba.
- **Dependencia con Tesorería:** para no crear una dependencia circular,
  `EmployeeLedgerModule` exporta el servicio del libro y `TreasuryModule` lo importa.
  Tesorería llama a un *hook* acotado en `payPaymentOrder` y `reversePaymentOrder`
  (§7).

### 5.2 Endpoints (prefijo `/api/payroll`)

| Método y ruta | Rol propuesto | Notas |
|---|---|---|
| `GET/POST/PATCH concepts` | Lectura PAYROLL_VIEW, escritura ADMIN | Catálogo |
| `GET employees/:id/compensations` · `POST` (versión nueva) | VIEW / MANAGE | Sin PATCH ni DELETE |
| `GET/POST employees/:id/bank-accounts` · `POST .../:id/close` | MANAGE | El CBU se enmascara si falta el permiso |
| `GET employees/:id/ledger?from&to&page` | VIEW | Saldo inicial, totales y página con saldo corrido |
| `POST employees/:id/ledger/adjustments` · `POST ledger/:entryId/reverse` | ADMIN | Con motivo obligatorio |
| `GET balances?companyId&status&asOf` | VIEW | Saldos consolidados |
| `POST advances` · `POST advances/:id/reverse` | MANAGE / ADMIN | Encabezado `Idempotency-Key` |
| `POST deduction-plans` · `POST installments/:id/skip` · `POST deduction-plans/:id/cancel` | MANAGE | |
| `POST runs` (empresa y período) · `GET runs` · `GET runs/:id` | PREPARE / VIEW | Crea el borrador y precarga |
| `PUT runs/:id/lines/:lineId/items` · `POST runs/:id/import` | PREPARE | Edición de ítems variables; importa CSV o XLSX con el neto de haberes |
| `POST runs/:id/recalculate` | PREPARE | Vuelve a leer saldos y cuotas |
| `POST runs/:id/confirm` | APPROVE | `Idempotency-Key` + `version` |
| `POST runs/:id/reverse` · `POST runs/:id/discard` | ADMIN | |
| `POST runs/:id/payment-batches` (kind) | PAY | |
| `GET payment-batches/:id/report.(pdf\|xlsx)` | EXPORT | Pasa a REPORTED |
| `POST payment-items/:id/execute` · `/confirm` · `/fail` | PAY | |
| `GET exports/balances.xlsx` · `GET exports/employees/:id/statement.xlsx` | EXPORT | |

DTOs con class-validator. Los importes se reciben **como texto decimal**
(`@IsDecimal({ decimal_digits: '0,2' })`), nunca como `number`. Después de cambiar los
DTOs se corren `openapi:export` y `openapi:types`.

### 5.3 Autorización

Hoy sólo existen USER y ADMIN.

- **Mínimo indispensable:** todo el módulo queda restringido a ADMIN, con aislamiento
  por `companyId` en cada consulta.
- **Recomendado:** sumar **permisos** a `User`, como `permissions Json` o una tabla
  `user_permissions` con códigos, y un decorador `@RequirePermissions()`. Así no se
  multiplican los roles. Los permisos serían:
  `PAYROLL_VIEW`, `PAYROLL_MANAGE` (perfiles, adelantos y descuentos),
  `PAYROLL_PREPARE`, `PAYROLL_APPROVE`, `PAYROLL_PAY`, `PAYROLL_EXPORT`,
  `PAYROLL_VIEW_BANK_DATA` y `PAYROLL_REVERSE`.
- **Separar quién prepara de quién confirma:** una opción de configuración
  (`payroll.requireDistinctApprover`) impide que confirme la misma persona que creó la
  liquidación. Viene desactivada por defecto, porque la empresa es chica (**P11**).
- **Alcance por empresa:** el ADMIN de Tesorería hoy ve todas las empresas. Hay que
  decidir si la nómina hace lo mismo o si se limita a `user.companyId` (**P12**).
- **Datos bancarios:** se enmascaran en la API (`****1234`) si falta
  `PAYROLL_VIEW_BANK_DATA`, y nunca aparecen en logs ni en `HistoryLog`.
- **Arreglo aparte que no es parte de este módulo:** `POST /reports/generate` no tiene
  `@Roles` (§1.4).

### 5.4 Transacciones

| Operación | Transacción | Bloqueos | Idempotencia |
|---|---|---|---|
| Registrar un adelanto por transferencia | 1 tx: adelanto, movimiento y auditoría | Empleado | `Idempotency-Key` |
| Adelanto en efectivo | tx 1: adelanto y orden de pago PENDING. tx 2 (pago en Tesorería): movimiento de caja, movimiento en el libro y cambio de estado | Caja, orden y empleado | Orden única por adelanto; movimiento único por orden |
| Confirmar una liquidación | **1 tx**: verificar estado y versión, bloquear la liquidación y a los empleados, recalcular S, insertar N×k movimientos, marcar cuotas y pasar a CONFIRMED | Liquidación y empleados (en orden) | `confirmIdempotencyKey` + `activeKey` |
| Reversar una liquidación | 1 tx | Igual | Un `reversalOfId` único por movimiento |
| Ejecutar un ítem bancario | 1 tx: cambio de estado y débito | Ítem y empleado | Movimiento único por ítem |
| Pagar en efectivo | Dentro de `payPaymentOrder` | Caja, orden y empleado | `paymentOrderId @unique` |

Para el volumen esperado (decenas de empleados por empresa), confirmar en una sola
transacción es viable: unas 10 inserciones por empleado. Si el volumen creciera, se
puede usar `createMany` por lote dentro de la misma transacción.

---

## 6. Arquitectura frontend

### 6.1 Navegación

Propongo un ítem de menú **«Sueldos»** (ícono `Banknote` o `HandCoins`), visible según
el permiso o rol, con un espacio de trabajo por pestañas como el de Tesorería.
`app/payroll/`:

| Pestaña o ruta | Contenido |
|---|---|
| `/payroll` (Resumen) | Período actual y su estado; elegibles; total de créditos y débitos; total a banco; remanente pendiente; saldos a favor y en contra; avisos (sin cuenta bancaria, sin perfil) |
| `/payroll/runs` y `/payroll/runs/[id]` | Lista de liquidaciones. Detalle editable: tabla por empleado con S, C, D, P, B y R, panel lateral con los ítems, importación, «Recalcular» y «Confirmar» (diálogo con resumen) |
| `/payroll/payments` | Lotes bancarios y de efectivo, estados por ítem, descarga de PDF y XLSX, «Marcar ejecutado» y «Confirmar» |
| `/payroll/accounts` | Saldos consolidados con filtros y exportación |
| `/payroll/advances` · `/payroll/deductions` | Altas con diálogo, historial y estados con badges |
| `/payroll/settings` | Catálogo de conceptos y opciones |

En la ficha del empleado, `app/employees/[id]/`, se suma la pestaña **«Cuenta
corriente»** (saldo, movimientos, exportación, adelantos y descuentos) y la pestaña
**«Remuneración»** (versión vigente, historial de versiones y cuentas bancarias). Ahí
es donde el usuario busca al empleado.

### 6.2 Componentes y estilo

- Se reutilizan `data-table-v2`, `form-dialog`, `alert-dialog`, `badge`,
  `report-export-menu`, `EmptyState` y `QueryErrorState`. `formatMoney` se mueve de
  `treasury-ui.tsx` a `lib/utils` para compartirlo.
- Los importes se manejan en el frontend como **texto** y se formatean con
  `Intl.NumberFormat('es-AR')`. Los totales se muestran tal como los calcula el
  servidor.
- Hay badges de estado consistentes: borrador, confirmada, reversada, programado,
  reportado, ejecutado, confirmado y fallido.
- Las mutaciones deshabilitan el botón mientras corren y mandan un `Idempotency-Key`
  (`crypto.randomUUID()` por intento de envío).
- Las operaciones sensibles (confirmar, reversar o ejecutar un lote) piden
  confirmación con un resumen de importes y, para reversar, el motivo escrito.

---

## 7. Integración con Tesorería

### 7.1 Qué se reutiliza

- La `PaymentOrder` con `payeeEmployeeId` y la finalidad `SALARY` ya existen. Al
  pagarse, generan un `CashMovement` EXPENSE con recibo, controlan el saldo y
  bloquean la caja.
- La reversa (`reversePaymentOrder`) genera el INCOME de devolución.
- Los recibos PDF sobre plantilla, la exportación de movimientos y los arqueos.

**Tesorería sigue siendo la única fuente de verdad del efectivo.** La nómina nunca
escribe en `cash_movements`.

### 7.2 Cambios mínimos necesarios en Tesorería

| # | Cambio | Por qué | ¿Esencial? |
|---|---|---|---|
| T1 | `CashPaymentPurpose.SALARY_ADVANCE`, con etiqueta «Adelanto de sueldo». La etiqueta de `EMPLOYEE_ADVANCE` pasa a ser «Fondos a rendir» | Hoy «adelanto a empleado» significa fondos a rendir, con su propia conciliación por rendiciones. Mezclar ese concepto con el adelanto de sueldo rompería esa lógica | Sí |
| T2 | *Hook* para el libro de empleados dentro de la tx de `payPaymentOrder` y `reversePaymentOrder` cuando `purpose ∈ {SALARY, SALARY_ADVANCE}`: genera el débito `CASH_PAYMENT`/`ADVANCE`, o su reversa | El pago y el débito ocurren juntos o no ocurren. Si se anula en caja, el saldo del empleado se corrige solo | Sí |
| T3 | Permitir órdenes `SALARY` a empleados `TERMINATED` cuya baja tenga menos de N días (o con un indicador de liquidación final) | Para pagar la liquidación final | Sí |
| T4 | Filtros en `GET payment-orders` (finalidad, empleado, estado y fechas) y paginación | Para ubicar los pagos de un lote y no depender de las últimas 200 | Sí |
| T5 | `Idempotency-Key` opcional en `createPaymentOrder` | Evitar órdenes duplicadas si se reintenta | Recomendado |
| T6 | No permitir **CANCELLED** en una orden vinculada a un lote si el ítem del lote no se cancela también; o hacer que cancelar la orden cancele el ítem | Consistencia entre el lote y la orden | Sí |
| T7 | La orden SALARY creada desde un lote **no** lleva categoría de gasto (ya es así hoy) | — | — |

### 7.3 Flujo de pago del remanente (si se aprueba, §8.1)

1. Liquidación confirmada → «Generar lote de efectivo»: un ítem por empleado con
   R > 0 y la caja elegida.
2. Por cada ítem se crea una `PaymentOrder` PENDING, SALARY, con beneficiario el
   empleado y concepto «Sueldo 2026-11 — remanente», y se guarda
   `paymentOrderId @unique` en el ítem. Todo en una tx, con idempotencia del lote.
3. El cajero paga cada orden desde Tesorería, como hoy. En la misma tx se generan el
   `CashMovement`, el recibo y el **débito en la cuenta del empleado** (T2), y el ítem
   pasa a EXECUTED.
4. **Pagos parciales:** el cajero puede pagar menos si cancela la orden y genera otra
   por el monto real (otra orden por el saldo). El ítem admite **varias órdenes**
   vinculadas. Para eso, `paymentOrderId` deja de estar en el ítem y pasa a una tabla
   `payroll_payment_item_orders` con `paymentOrderId @unique`. Lo que falta pagar
   queda reflejado en el saldo de la cuenta corriente: no hay que llevar otra cuenta.
5. **Anulación:** si se reversa la orden en Tesorería (sólo ADMIN), el hook genera la
   reversa en el libro y el ítem vuelve a SCHEDULED o pasa a FAILED.
6. **Conciliación:** el reporte «Liquidación vs. pagos» muestra, por empleado y
   período, P, el total bancario ejecutado, el total en efectivo pagado y el saldo.
   Una consulta de control verifica que cada `CashMovement` con finalidad SALARY o
   SALARY_ADVANCE tenga exactamente un movimiento en el libro, y al revés.

### 7.4 Depósitos bancarios y la ausencia de un módulo de bancos

Tesorería no maneja bancos. Para no crear un «banco paralelo», los depósitos se
registran **sólo** como ítems del lote bancario, con referencia, fecha y comprobante
opcional en `ServerFile`, y como débito en el libro.

Un futuro módulo de cuentas bancarias y conciliación de extractos podría vincularse a
`PayrollPaymentItem` sin cambiar este diseño. Lo dejo como **mejora opcional**.

---

## 8. Investigación externa y consideraciones legales

> Esto **no** es asesoramiento legal. Todo lo que sigue debe validarlo el contador o
> abogado laboralista de la empresa. Además, una parte de las fuentes son notas de
> prensa o de divulgación: no pude acceder al texto consolidado de Infoleg porque el
> sitio no respondió.

### 8.1 Forma de pago: Ley 27.802 de Modernización Laboral (crítico)

- La Ley 27.802 se publicó en el Boletín Oficial el 6 de marzo de 2026. Según las
  fuentes consultadas, modificó el art. 124 de la LCT: las remuneraciones deben
  pagarse **únicamente por acreditación en una cuenta bancaria** (o de una institución
  oficial de ahorro) a nombre del trabajador. **Se elimina el pago en efectivo y con
  cheque** y quedaron excluidas las billeteras virtuales
  ([Deloitte](https://www.deloitte.com/latam/es/services/legal/perspectives/reforma-laboral-2026.html),
  [Infobae, 06/03/2026](https://www.infobae.com/politica/2026/03/06/reforma-laboral-que-dice-la-reglamentacion-de-la-ley-y-cuales-son-los-principales-cambios-para-el-trabajador/),
  [Infobae, 11/02/2026](https://www.infobae.com/economia/2026/02/11/los-bancos-le-ganaron-a-las-fintech-la-reforma-laboral-no-permitira-pagar-salarios-en-billeteras-virtuales/),
  [Calcular Sueldo](https://calcularsueldo.com.ar/normas-y-leyes/14140/asi-deben-ser-los-recibos-de-sueldo-en-2026-tras-la-reforma-laboral.html)).
- **Consecuencia:** pagar en efectivo una parte de la **remuneración** probablemente no
  sea legal. Sí hay movimientos que **no son remuneración** y podrían pagarse en
  efectivo, como el **reintegro de gastos rendidos con comprobante** (peajes, playas)
  o la devolución de fondos a rendir. La misma reforma declara no remunerativos los
  gastos de telefonía e internet con fines laborales.
- **Regla confirmada (P2, 07/12/2026):** el neto del recibo va al banco y el resto
  se paga en efectivo. Si «el resto» son sólo reintegros de gastos y otros pagos no
  remunerativos, el esquema se ajusta a la ley. Si incluye remuneración, sigue
  habiendo riesgo (P2b).
- **Propuesta técnica neutral:** el sistema modela el remanente como un importe con un
  **medio de pago configurable** (`BANK` o `CASH`) y una marca de concepto
  remunerativo o no remunerativo. Así se puede, por ejemplo, permitir efectivo sólo
  para conceptos no remunerativos, si el asesor lo aprueba. La fase 6 queda bloqueada
  hasta tener esa respuesta (**P2**).

### 8.2 Otras normas relevantes de la LCT (Ley 20.744): **verificar en el texto oficial**

Fuente oficial: [Infoleg, LCT, texto actualizado](https://servicios.infoleg.gob.ar/infolegInternet/anexos/25000-29999/25552/texact.htm).
No pude acceder a ella durante este análisis, así que los datos siguientes son de
conocimiento general y hay que confirmarlos:

| Art. | Tema | Implicancia para el sistema |
|---|---|---|
| 128 | Plazo de pago: hasta 4 días hábiles después del vencimiento del período mensual | Alerta de vencimiento para los lotes bancarios |
| 130 | Tope de los adelantos (tradicionalmente, 50% de la remuneración de un período) y obligación de recibo firmado | Advertencia configurable y recibo del adelanto (Tesorería ya lo emite si es en efectivo) |
| 131-133 | Retenciones permitidas y tope de deducciones por período (tradicionalmente, 20% de la remuneración en dinero) | Tope configurable como advertencia en los descuentos |
| 121-122 | SAC: 50% de la mayor remuneración mensual del semestre, en junio y diciembre | Se sigue cargando el importe que calcula el liquidador; no se calcula |
| 138-140 | Recibo de sueldo y su contenido. Según la reforma, se admite el recibo digital con firma electrónica o digital | SAE **no** emite recibos de sueldo; puede guardar el PDF que entrega el liquidador en `ServerFile` |
| 52 | Libro especial de sueldos | Lo lleva el liquidador (LSD) |

### 8.3 Obligaciones ante ARCA

El **Libro de Sueldos Digital** une el libro de sueldos con la declaración jurada
F.931. El empleador parametriza sus conceptos y los asocia a los códigos de ARCA
([ARCA – LSD](https://www.arca.gob.ar/LibrodeSueldosDigital/empleadores/empleadores-alcanzados.asp),
[definición](https://www.afip.gob.ar/LibrodeSueldosDigital/novedades-beneficios/definicion.asp)).

SAE **no** genera el LSD ni el F.931. A futuro podría exportar novedades (por
ejemplo, conceptos variables por empleado) en el formato que pida el liquidador. Es
una mejora opcional.

### 8.4 Convenio colectivo

Los choferes podrían estar encuadrados en el **CCT 40/89 (Camioneros)**. Ese convenio
fija básicos por categoría y viáticos de comida, pernocte y adicionales que se
actualizan por planilla (según
[Perfil](https://www.perfil.com/noticias/economia/escala-salarial-de-camioneros-todos-los-sueldos-basicos-y-horas-extras-de-agosto-de-2026-a35.phtml)
e [iProfesional](https://www.iprofesional.com/management/454524-camioneros-2026-como-quedo-la-nueva-escala-salarial-tras-el-ultimo-acuerdo-paritario);
son fuentes de prensa: hay que verificar con la homologación en el Boletín Oficial).

Hay que confirmar el encuadre (**P5**). El MVP **no** carga escalas de convenio: la
estructura de conceptos permite sumarlas más adelante.

### 8.5 Otros cambios de la reforma con impacto (según prensa; verificar)

- Base indemnizatoria limitada a la remuneración mensual, normal y habitual (sin SAC
  ni vacaciones).
- Fondo de Asistencia Laboral (FAL): contribución mensual para indemnizaciones.
- Componentes «dinámicos» de la remuneración.
- Vacaciones fraccionables.
- Libros laborales digitales con conservación por 10 años.

Para SAE, esto implica conservar los datos de nómina **al menos 10 años** sin borrado
físico, lo que es coherente con el diseño inmutable.

### 8.6 Buenas prácticas aplicadas (libro y software de nómina)

- **Libro de solo agregar, con reversas y sin `UPDATE` ni `DELETE` de importes.** Es el
  patrón contable clásico
  ([M. Fowler, Accounting Patterns](https://martinfowler.com/eaaDev/AccountingNarrative.html))
  y el que ya usa Tesorería en `cash_movements`.
- **Saldo derivado y no editable.** Si hay una caché, se actualiza en la misma
  transacción y se verifica por job.
- **Decimal fijo y redondeo por ítem**, nunca coma flotante. Lo mismo vale en Excel:
  los totales se calculan con Decimal en el servidor y se escriben ya calculados, o
  con fórmulas `SUM` sobre valores ya redondeados.
- **Idempotencia** con claves únicas por origen y `Idempotency-Key` en las mutaciones
  críticas.
- **Estados explícitos de los pagos** (programado, reportado, ejecutado, confirmado) y
  **conciliación** periódica entre la nómina, la caja y el banco.
- **Separación de funciones** (quien prepara y quien aprueba) y **mínimo privilegio**
  para los datos bancarios.
- **Copia congelada** de las condiciones vigentes en cada liquidación.

---

## 9. Roadmap de desarrollo

Propongo **reordenar** la secuencia del pedido: el libro va primero, porque todo lo
demás escribe en él, y Tesorería se integra junto con los adelantos, porque los
adelantos en efectivo ya la necesitan. Las estimaciones son para un desarrollador
asistido, en semanas de trabajo efectivo.

| Fase | Objetivo | Backend | Frontend | BD | Tesorería | Depende de | Esfuerzo | Riesgos |
|---|---|---|---|---|---|---|---|---|
| **0. Decisiones y preparación** | Cerrar las preguntas de §10 (sobre todo P1, P2 y P9) y la validación legal; arreglar Jest | Arreglar Jest (ESM) o definir pruebas de funciones puras con `tsx --test` | — | — | — | — | 0,5-1 sem (más el tiempo del asesor) | Que la respuesta legal cambie el alcance |
| **1. Libro y catálogos** | Cuenta corriente operativa | `EmployeeLedgerService`, conceptos, ajustes y reversas, saldo y estado de cuenta, permisos (o sólo ADMIN) y auditoría en `HistoryLog` | Pestaña «Cuenta corriente», ajuste manual, catálogo | Conceptos y libro; `HistoryType` | — | 0 | 1,5-2 sem | Definir bien los tipos de movimiento |
| **2. Remuneración y datos bancarios** | Perfiles versionados | Compensaciones y cuentas bancarias con enmascarado | Pestaña «Remuneración», historial | 3 tablas | — | 1 | 1-1,5 sem | Datos bancarios sensibles |
| **3. Adelantos, descuentos y Tesorería** | Adelantos sin doble descuento y préstamos en cuotas | Adelantos, planes y cuotas; T1-T5 | Pantallas de adelantos y descuentos; nueva finalidad en Tesorería | 4 tablas; enum de Tesorería | **T1-T5** | 1 | 2-2,5 sem | Tocar `payPaymentOrder` (cubrirlo con pruebas) |
| **4. Liquidación mensual** | Borrador, vista previa, confirmación y reversa | Calculadora pura, liquidaciones y líneas, importación de netos, confirmación idempotente | Pantalla de liquidación con edición, importación y confirmación | 3 tablas | — | 2, 3 | 2,5-3 sem | Reglas del reparto con el banco (P2) |
| **5. Lotes bancarios y reportes** | Preparar transferencias | Lotes, estados, PDF (pdfkit) y XLSX | Pantalla de pagos | 2 tablas | — | 4 | 1,5 sem | Formato del archivo del banco (P10) |
| **6. Remanente en efectivo** | Pagos por caja | Lote de efectivo → órdenes de pago; pagos parciales; T6 | Botón en lote y vínculo con Tesorería | 1 tabla puente | **T6** | 4, 3 · **visto bueno legal** | 1-1,5 sem | **Legal (§8.1)** |
| **7. Reportes y exportaciones** | Saldos consolidados, estado de cuenta individual, conciliación | Servicios ExcelJS con helpers compartidos | Menús de exportación | — | — | 1 (parcial), 4-6 | 1-1,5 sem | — |
| **8. Migración y puesta en producción** | Pasar de la planilla al sistema | Script de importación (saldo inicial y, opcionalmente, historial), conciliación contra la planilla | — | Datos | — | Todas | 1-1,5 sem | Diferencias de redondeo y orden |

**Total estimado:** 12 a 16 semanas, sin contar la espera de las respuestas de negocio
y legales.

**Qué se puede hacer en paralelo:**

- la fase 2 con la fase 3, una vez lista la 1;
- la fase 5 con la fase 6, una vez lista la 4;
- la fase 7 (saldos y estado de cuenta) apenas termina la 1;
- el endurecimiento de seguridad (permisos) en paralelo con las fases 1 y 2.

**MVP sugerido:** fases 1 a 5 y 7, más la 8 con saldo inicial. Así se reemplaza la
planilla con pagos 100% bancarios, que es el escenario legalmente seguro. La fase 6 se
agrega después del visto bueno.

### Estrategia de pruebas

- **Unitarias (funciones puras):**
  - `computeLine`: S, C, D, P, B y R;
  - las reglas de reparto bancario (con tope en P, P negativo, depósito fijo mayor que
    P);
  - el redondeo;
  - las cuotas (última cuota con diferencia de redondeo);
  - la elección de la versión vigente por fecha;
  - el saldo corrido y el saldo inicial por rango.
- **Integración (contra una base de prueba aparte, nunca la de desarrollo):**
  - confirmar una liquidación (inserciones, cuotas aplicadas, idempotencia con la misma
    clave);
  - dos confirmaciones concurrentes: una gana y la otra recibe 409;
  - reversar una liquidación con y sin pagos;
  - un adelanto en efectivo de punta a punta (orden → pago → débito → reversa →
    contraasiento);
  - un lote bancario (ejecutar → débito; fallar → reversa);
  - un pago parcial en efectivo;
  - una orden de Tesorería cancelada o reversada;
  - las exportaciones a Excel (abrir el archivo y verificar totales, filtros y filas
    congeladas).
- **Casos borde:**
  - empleado sin perfil, o con sueldo cero;
  - empleado que ingresa o egresa dentro del período;
  - empleado suspendido;
  - varios adelantos en el mismo período;
  - saldo previo negativo;
  - empleado sin datos bancarios;
  - liquidación duplicada;
  - ajuste después de confirmar;
  - empleado sin empresa;
  - importación con importes de 3 decimales.
- **Conciliación de la migración:** el saldo de cada empleado en SAE a la fecha de
  corte tiene que coincidir con la planilla, con una diferencia de hasta $0,01 por
  redondeo, documentada.
- **Navegador:** cada pantalla se prueba contra el backend local y después se limpian
  los datos de prueba (regla de `CLAUDE.md`).

---

## 10. Preguntas abiertas y decisiones de negocio

| # | Pregunta | Por qué importa | Default recomendado |
|---|---|---|---|
| **P1** ✅ | ¿«Haberes YYYY-MM» es el **neto del recibo** de la liquidación formal? | Define si SAE carga o importa el dato, o lo calcula | **Aclarada en V1 (07/12/2026):** «Haberes» es el **sueldo acordado**. El **neto del recibo** del estudio contable es lo que se deposita en el banco. Ver §V1 |
| **P2** ✅ | ¿Cuál es la regla del depósito bancario? | Es la regla central del reparto y tiene **riesgo legal** | **Respondida: al banco va el neto del recibo; lo demás, en efectivo.** Regla `CONCEPT_AMOUNT` con `HABERES_NETO` (y `SAC`). Ver P2b |
| **P2b** | El 05/11 se depositaron 1.210.000 a todos y hay una fila «Pago / Depósito CA» del 11/11 **sin importe**. ¿El neto se deposita **en dos partes**? ¿El efectivo cubre sólo reintegros de gastos y otros pagos no remunerativos, o también parte del neto? | Si el neto va completo al banco y en efectivo sólo se pagan conceptos no remunerativos, el esquema es **compatible con la Ley 27.802** | Permitir varios ítems bancarios por período (depósitos parciales). Efectivo sólo para conceptos no remunerativos, salvo que el asesor diga otra cosa |
| **P3** ✅ | ¿Qué son los **300.000** de la columna E de la hoja `Saldo`? | Es una regla oculta en la planilla | **Respondida: es el adelanto de noviembre ya precargado** (sin fecha). La hoja lo vuelve a sumar para mostrar el saldo real. En SAE no existe esa situación: un adelanto sólo aparece en la cuenta cuando se entrega |
| **P4** | ¿El adelanto quincenal (300.000) es fijo por empleado? ¿Hay que generarlo en lote? | Podría ser un «lote de adelantos» mensual | Sí: un lote de adelantos opcional, que reutiliza los lotes bancarios |
| **P5** | Encuadre convencional de los choferes (¿CCT 40/89?) y de otros empleados | Alcance futuro de los cálculos de convenio | No calcular convenio en el MVP |
| **P6** | Los «Gastos (Playa + Peaje)», ¿salen de **rendiciones** de Tesorería o de comprobantes que trae el chofer? | Se podrían acreditar automáticamente desde las rendiciones aprobadas y evitar doble carga | Concepto manual en el MVP; integración con rendiciones como mejora |
| **P7** | ¿Cuántas empresas liquidan? ¿Todos los empleados en SAE tienen `companyId`? | Aislamiento por empresa y elegibles | Liquidación por empresa |
| **P8** | ¿Se liquida a los suspendidos? ¿Cómo se maneja la liquidación final de una baja? | Elegibilidad | Incluir a los suspendidos con aviso; la liquidación final con indicador |
| **P9** | ¿El depósito se debita al **ejecutarse** la transferencia o al **confirmarse** en el extracto? | Momento en que el saldo refleja el pago | Al ejecutarse (es lo que hace la planilla) |
| **P10** | ¿Qué banco o bancos se usan? ¿Hace falta un archivo de pago masivo (por ejemplo, un TXT de pago de haberes) además del PDF y el XLSX? | Permite automatizar la carga en el home banking | PDF y XLSX en el MVP; archivo de banco como mejora |
| **P11** | ¿Quién prepara y quién aprueba? ¿Hacen falta dos personas distintas? | Separación de funciones | Opción configurable, desactivada |
| **P12** | ¿Un ADMIN ve todas las empresas o sólo la suya? ¿Hacen falta usuarios no ADMIN con acceso parcial a la nómina? | Permisos | Sólo ADMIN en el MVP; permisos finos en la fase 1 si hacen falta |
| **P13** | ¿Cómo se migra la historia: sólo el saldo inicial, los últimos 12-24 meses o todo desde 2011? | Esfuerzo y calidad de los datos | Saldo inicial al 31/12/2026 más la planilla adjunta; opcionalmente, los últimos 12 meses como `MIGRATION` |
| **P14** | La retención por alimentos («Depósito CJ»): ¿se sigue registrando en SAE? | Es una deducción legal del liquidador | Registrarla como débito informativo con concepto propio |
| **P15** | Préstamo de 2,5 M en cuotas: ¿la entrega original se debitó en la cuenta? | Para no duplicar el débito al migrar | Plan de cuotas sin débito de la entrega (modelo de §3.5) |
| **P16** | ¿Se puede **cerrar** un período (bloquear ajustes con fecha efectiva anterior)? | Estabilidad de los reportes | Ajustes siempre con fecha actual; cierre de período como mejora |

---

## 11. Criterios de aceptación

**Cuenta corriente**

- El saldo de un empleado es igual a la suma de sus movimientos.
- No hay endpoint que edite ni borre importes.
- Una reversa deja el saldo como estaba y no puede repetirse.
- El estado de cuenta de un rango cumple: saldo inicial + créditos − débitos = saldo
  final, y coincide con el saldo de la API a esa fecha.

**Remuneración**

- Al crear una versión con `effectiveFrom = 01/12`, la de noviembre queda cerrada al
  30/11.
- Una liquidación de noviembre confirmada antes del cambio conserva su copia intacta.

**Adelantos**

- Un adelanto de 100.000 genera un único débito.
- Al liquidar el período, la línea muestra S ya reducido y **no** genera otro débito.
- Si se reintenta con el mismo `Idempotency-Key`, no se duplica.
- Un adelanto en efectivo sólo se debita cuando se paga la orden en Tesorería. Si la
  orden se reversa, se reversa el débito.

**Descuentos**

- Una cuota programada para 2026-12 se aplica sólo en la liquidación de 2026-12,
  exactamente una vez.
- Si se omite, queda `SKIPPED` con su motivo.
- Un descuento `IMMEDIATE` no aparece en la liquidación.

**Liquidación**

- No puede haber dos liquidaciones vivas para la misma empresa y período.
- La vista previa reproduce el ejemplo de §3.3 (P = 1.250.000, B = 900.000,
  R = 350.000).
- Dos confirmaciones simultáneas: una tiene éxito y la otra recibe 409, sin
  movimientos duplicados.
- Reversar genera contraasientos de todos los movimientos y libera el período.

**Banco**

- El PDF y el XLSX muestran totales que coinciden con la suma de los ítems, la
  cantidad de empleados y la sección de datos faltantes.
- El CBU sale enmascarado si falta el permiso.
- Generar el reporte no modifica ningún saldo.
- Ejecutar un ítem genera un único débito.

**Tesorería**

- Pagar una orden de un lote genera el `CashMovement`, el recibo y el débito en el
  libro dentro de la misma transacción. Si cualquiera de las tres cosas falla, no se
  genera ninguna.
- El control «movimientos de caja SALARY/SALARY_ADVANCE ↔ movimientos del libro» da
  cero diferencias.
- Las rendiciones (`EMPLOYEE_ADVANCE`) funcionan igual que antes.

**Excel**

- Los dos informes (saldos consolidados y estado de cuenta individual) tienen
  encabezado, formato `#,##0.00`, fechas `dd/mm/aaaa`, autofiltro, fila de encabezado
  congelada, totales y nombres de hoja en español.
- Abren sin advertencias en Excel y LibreOffice.

**Seguridad**

- Un usuario sin permiso recibe 403 en todos los endpoints de nómina, y la nómina no
  sale por `/reports/generate`.

**Migración**

- Los saldos de SAE a la fecha de corte coinciden con la planilla (con diferencia
  ≤ $0,01 por empleado, documentada).

---

## 12. Registro de decisiones de arquitectura (ADR)

1. **SAE no liquida sueldos según la ley:** gestiona lo acordado, la cuenta corriente y
   los pagos, e importa el neto legal. *Motivo:* el riesgo legal y la planilla actual
   ya funcionan así.
2. **Libro inmutable con saldo calculado, sin tabla de saldos.** *Motivo:* es
   consistente con Tesorería y el volumen es bajo.
3. **El adelanto simple se debita en la entrega; el préstamo se descuenta por cuotas.**
   *Motivo:* evita el doble descuento y refleja las dos prácticas de la planilla.
4. **La liquidación sugiere B y R; los pagos son lotes aparte con estados propios.**
   *Motivo:* distingue lo calculado de lo pagado.
5. **El efectivo sólo se mueve por `PaymentOrder` de Tesorería, con un hook
   transaccional hacia el libro.** *Motivo:* una sola fuente de verdad del efectivo.
6. **Nueva finalidad `SALARY_ADVANCE`, distinta de `EMPLOYEE_ADVANCE` (fondos a
   rendir).** *Motivo:* son conceptos y conciliaciones distintos.
7. **Reportes con servicios ExcelJS y pdfkit dedicados, no con el endpoint genérico.**
   *Motivo:* el formato es profesional y el genérico no controla permisos.
8. **Importes como `Decimal(15,2)` de punta a punta, transportados como texto, con
   redondeo HALF_UP por ítem.**

---

### Archivos clave revisados

- `sae-backend/prisma/schema.prisma` (Employee, Person, HistoryLog, CashBox,
  CashMovement, PaymentOrder, CashRendition).
- `sae-backend/src/modules/treasury/treasury.service.ts` (`createPaymentOrder`,
  `payPaymentOrder`, `reversePaymentOrder`, `reverseMovement`, `lockCashBoxes`,
  `calculateBalance`, `validateMovementPurpose`).
- `sae-backend/src/modules/treasury/cash-movements-excel.service.ts`,
  `sae-backend/src/reports/**`.
- `sae-backend/src/common/guards/roles.guard.ts`, `src/auth/strategies/jwt.strategy.ts`.
- `sae-frontend/lib/navigation.ts`, `proxy.ts`, `app/employees/[id]/layout.tsx`,
  `components/treasury/*`.
