# Análisis y Plan: Plantillas de Configuración de Ejes y Gestión Visual de Neumáticos

**Estado:** Fases 0–5 completadas (pendiente de commit)  
**Última actualización:** 3 de diciembre de 2026

Este documento guarda el análisis técnico del estado actual del módulo de ejes y neumáticos y define el plan por fases para:
1. Administrar **plantillas reutilizables de configuración de ejes** (camiones, camionetas, acoplados, tractores, etc.) y asignarlas a equipos en un clic.
2. Renovar el **diagrama visual de ejes** con vista vertical de chasis (similar a la referencia visual solicitada, adaptada al diseño actual de SAE en verde primario `primary-*`, grises `gray/slate` y componentes shadcn/ui).
3. Sanear los bugs detectados en el flujo actual de asignación, rotación y eventos.

---

## Parte 1: Análisis del estado actual

### 1.1 Modelo de datos (`sae-backend/prisma/schema.prisma`)

- **Catálogo de neumáticos**:
  - `TireSize` (`mainCode`, `width`, `aspectRatio`, `rimDiameter`) + `TireSizeAlias` (`aliasCode`).
  - `TireModel` (`brandId`, `sizeId`, `name`, `construction`, `loadIndex`, `speedSymbol`, `plyRating`, `treadPattern`).
  - `Tire` (`serialNumber` único, `modelId`, `position` [`TirePosition`], `status` [`TireStatus`: `IN_STOCK`, `IN_USE`, `UNDER_REPAIR`, `RECAP`, `DISCARDED`], `totalKm`, `recapCount`, `lastRecapAt`, `lastRecapId`, soft delete con `isActive`/`deletedAt`).
- **Configuración física del equipo**:
  - `Equipment` → `EquipmentAxle` (`equipmentId`, `order`, `axleType` [`FRONT`, `DRIVE`, `TRAILER`, `TAG`], `wheelCount`, `description`).
  - `EquipmentAxle` → `TirePositionConfig` (`axleId`, `positionKey`, `side` [`LEFT`, `RIGHT`, `INNER`, `OUTER`], `isDual`).
- **Ciclo de vida y trazabilidad**:
  - `TireAssignment`: vincula `tireId` y `positionConfigId` (`startDate`, `endDate` `null` mientras está montado, `kmAtStart`, `kmAtEnd`).
  - `TireRotation`: historial de rotaciones (`fromEquipmentId`, `toEquipmentId`, `fromPosition`, `toPosition`, `rotationDate`, `kmAtRotation`).
  - `TireInspection`: inspecciones (`pressure`, `treadDepth`, `observation`, `inspectionDate`).
  - `TireRecap`: recapados (`recapNumber`, `provider`, `cost`, `kmAtRecap`, `recapType`).
  - `TireEvent`: timeline unificado (`ASSIGNMENT`, `UNASSIGNMENT`, `ROTATION`, `INSPECTION`, `RECAP`, `DISCARD`, `OTHER`).

### 1.2 Flujo actual de configuración de ejes

- **Backend**:
  - `sae-backend/src/modules/equipment/equipment-axles/equipment-axles.controller.ts` y `equipment-axles.service.ts` (`/api/equipment-axles`):
    - `POST /api/equipment-axles/with-positions`: crea en una `$transaction` un `EquipmentAxle` junto con sus `TirePositionConfig`.
    - `GET /api/equipment-axles/positions/equipment/:equipmentId`: devuelve todas las `TirePositionConfig` del equipo ordenadas por `axle.order` y `positionKey`.
  - `sae-backend/src/modules/tires/tire-positions/tire-positions.service.ts` (`/api/tires/positions`): CRUD individual de posiciones.
- **Frontend**:
  - `sae-frontend/app/equipments/[id]/axle-configurator/page.tsx`: muestra el diagrama actual (`AxleDiagram`) y permite abrir `EquipmentAxleConfigurator`.
  - `sae-frontend/components/equipment/equipment-axle-configurator.tsx`: obliga a cargar eje por eje manualmente (`order`, `axleType`, `wheelCount`, `description`), autogenerando posiciones para `wheelCount` de `2`, `4` o `6`.
  - **Limitación operativa actual**: cada equipo debe configurarse eje por eje de forma manual; no existen plantillas reutilizables por tipo/configuración de vehículo ni asignación masiva desde plantilla.

### 1.3 Flujo actual de asignación y manejo de neumáticos

El flujo principal vive en `sae-frontend/app/tires/assignments/TireAssignmentsContainer.tsx` (`/tires/assignments`):

1. **Diagrama** (`sae-frontend/components/tire/tire-axle-diagram.tsx`):
   - Agrupa `TirePositionConfig` por `axleId`, intenta ordenar por `side`, empareja duales por prefijo de `positionKey` y pinta círculos con `tireStatusColors` (`IN_USE` vs `DEFAULT`).
   - Visualmente hoy muestra tarjetas apiladas con una línea gris horizontal y círculos punteados sin forma de neumático, sin código visible debajo, sin distinción direccional ni columna central de chasis.
2. **Montar** (`tire-assignments-dialog.tsx` → `POST /api/tires/assignments/mount`):
   - Filtra neumáticos `IN_STOCK`. En `TireAssignmentsService.mount` valida que el neumático no tenga un `TireAssignment` abierto, crea el `TireAssignment`, actualiza `tire.status = "IN_USE"` y `tire.position = positionConfig.positionKey`, y registra `TireEvent`.
3. **Desmontar** (`tire-unmount-dialog.tsx` → `PUT /api/tires/assignments/unmount`):
   - Cierra `endDate` y `kmAtEnd`, suma `deltaKm = kmAtEnd - kmAtStart` a `tire.totalKm` (si es positivo), cambia `tire.status` al estado elegido (`IN_STOCK`, `UNDER_REPAIR`, etc.), pasa `tire.position` a `"UNKNOWN"` y registra `TireEvent`.
4. **Rotar** (`tire-rotate-dialog.tsx` → `POST /api/tires/rotations`):
   - Crea `TireRotation`, actualiza `tire.position = dto.toPosition`, reasigna `positionConfigId` en el `TireAssignment` abierto y crea `TireEvent`.
5. **Inspecciones y Recapados** (`tire-inspections.service.ts`, `tire-recaps.service.ts`):
   - Registran mediciones y recapados (`recapCount`, `status = "RECAP"`, `lastRecapAt`, `lastRecapId`). Bloquean `remove` con `ConflictException` por ser registros históricos.

### 1.4 Bugs e inconsistencias detectados en el código actual

1. **Panel lateral no detecta neumáticos montados** (`sae-frontend/components/tire/tire-actions-panel.tsx`):
   - `TireAssignmentsService.getOpen()` llama `GET /api/tires/assignments/open`, que devuelve `{ data: assignments }`, pero `ApiClient.get` (`sae-frontend/lib/api/apiClient.ts`) devuelve el JSON crudo sin desenvolver `.data`. El `select` hace `Array.isArray(data) ? data : []`, resultando siempre en `[]` (además de consultar todas las asignaciones globales en lugar de filtrar por `selectedEquipment.id`).
2. **Eventos `TireEvent` duplicados** (`tire-assignments.service.ts`, `tire-rotations.service.ts`, `tire-inspections.service.ts`, `tire-recaps.service.ts`):
   - Cada operación crea un `tx.tireEvent.create(...)` dentro de la transacción **y además** llama a `this.events.createEvent(...)` fuera de la transacción, generando 2 registros por evento.
3. **Falta de validación de posición ocupada y estado al montar** (`tire-assignments.service.ts`):
   - `mount` valida que el *neumático* no esté montado, pero no verifica que `positionConfigId` no tenga ya otro `TireAssignment` con `endDate: null`, ni que el neumático tenga `status === "IN_STOCK"`.
4. **Rotación inter-equipo incompleta en UI** (`sae-frontend/components/tire/tire-rotate-dialog.tsx`):
   - `useGetByEquipment` y `useGetOpenByEquipment` consultan siempre `selectedEquipment?.id` (equipo origen) en vez del equipo destino (`formData.toEquipmentId`) cuando se elige rotación inter-equipo.
5. **Duplicación en `groupBySide` cuando `side` es `INNER` u `OUTER`** (`sae-frontend/components/tire/tire-axle-diagram.tsx`):
   - Tanto `leftGroup` como `rightGroup` incluyen `INNER` y `OUTER`.
6. **Acoplamiento entre `TirePositionConfig.positionKey` (`String`) y `Tire.position` (`enum TirePosition`)**:
   - `positionKey` acepta cualquier string sin restricción de unicidad por eje/equipo ni validación contra el enum `TirePosition`; valores fuera del enum fallan al actualizar `Tire.position`.
7. **Auth/userId pendiente en `TireAssignmentsController`**:
   - No tiene `@UseGuards(JwtAuthGuard, RolesGuard)` y comenta `/*, userId */`, dejando `userId` vacío en eventos.
8. **Query params duplicados en otros servicios de equipos** (ya corregido en `equipment-axles.service.ts`):
   - `sae-frontend/lib/api/equipments/equipment-models.service.ts` y `equipment-types.service.ts` mantienen el mismo patrón de `QueryBuilder.buildUrl(this.basePath, filter)` + `QueryBuilder.buildSpecific(...)`.

---

## Parte 1.5: Buenas prácticas de la industria investigadas (TMC / VMRS / Fleet TMS)

Basado en estándares comerciales de gestión de flotas (**TMC/ATA VMRS Code Key 23**, **SAE J1587** y plataformas como Fleetio, RTA, Prolog y VecFleet):

1. **Numeración estándar de frente→atrás e izquierda→derecha** (mirando desde la cabina hacia adelante):
   - Ejes numerados secuencialmente de adelante hacia atrás (`1` direccional, `2..N` tracción / remolque).
   - En cada eje, de izquierda a derecha: en duales el orden físico siempre es **`[Izq Externo] [Izq Interno]` | chasis | `[Der Interno] [Der Externo]`** (coincide 1:1 con la imagen de referencia: `3, 4 | 5, 6` y `7, 8 | 9, 10`).
   - Se recomienda conservar el número secuencial (`1..N`) visible dentro del dibujo del neumático y mantener el código estructurado (`DI`, `DD`, `E2ID`, `E2II`, `E2DI`, `E2DD`) como identificador técnico/VMRS.
2. **Plantillas por tipo de activo (Power Unit vs Towed Unit vs Agrícola)**:
   - Separar claramente unidades tractoras/vehículos (con eje direccional `FRONT`) de acoplados/implementos (ejes `TRAILER`/`TAG` sin dirección).
   - Permitir asignar una plantilla con un clic al equipo, clonando ejes y posiciones sin obligar a cargar manualmente cada rueda.
3. **Historial inmutable de asignaciones (Ledger pattern) al rotar**:
   - **Mejora clave respecto al código actual**: actualmente `TireRotationsService.create` sobrescribe `positionConfigId` sobre el `TireAssignment` abierto, lo que borra en qué posición/equipo estuvo montado previamente y dificulta calcular kilómetros por posición o CPK (Costo por Kilómetro).
   - **Práctica recomendada**: al rotar, **cerrar** el `TireAssignment` actual (`endDate`, `kmAtEnd`, sumando `deltaKm` a `tire.totalKm`) y **abrir un nuevo `TireAssignment`** en la `positionConfigId` destino (`startDate`, `kmAtStart`), además de guardar el registro `TireRotation`.
4. **Semáforo visual de salud en el diagrama**:
   - Usar la franja inferior de cada rueda (como en la imagen de referencia: verde / ámbar / rojo) para reflejar el estado o última inspección (`treadDepth` / presión), y gris discontinuo cuando la posición está vacía.
5. **Validaciones operativas en taller**:
   - Evitar montar dos neumáticos en la misma posición simultáneamente.
   - Advertir (o validar) al montar en duales si la medida (`TireSize`) difiere de la rueda compañera del mismo lado, ya que diámetros distintos sobrecargan la cubierta mayor.
   - Guardar el contador de vidas/recapados (`0 = nueva`, `1 = 1er recap`, etc.) y el costo de compra/recapado para habilitar reportes futuros de **CPK**.

---

## Parte 2: Propuesta funcional y visual

### 2.1 Modelo de Plantillas de Configuración de Ejes

Se busca que el usuario cree/administre plantillas reutilizables una sola vez y luego, al dar de alta o abrir un equipo, simplemente elija una plantilla (o la aplique sugerida por su `EquipmentType`) para generar todos sus ejes y posiciones de inmediato.

#### Entidades propuestas

- **`AxleTemplate`** (`axle_templates`):
  - `id`, `code` (único opcional, ej. `CAMION_6X4`), `name` (ej. `"Camión 6x4 (10 ruedas)"`), `description`, `equipmentTypeId?` (vínculo opcional a `EquipmentType` para sugerir plantilla por defecto según tipo de equipo), `wheelCount` (total cacheado/calculado o derivado), `isActive`, `deletedAt`, `createdAt`, `updatedAt`.
- **`AxleTemplateAxle`** (`axle_template_axles`):
  - `id`, `templateId`, `order` (1, 2, 3...), `axleType` (`FRONT` | `DRIVE` | `TRAILER` | `TAG`), `wheelCount` (2, 4, 6...), `description`.
- **`AxleTemplatePosition`** (`axle_template_positions`):
  - `id`, `templateAxleId`, `positionNumber` (1..N correlativo para mostrar en el diagrama, ej. `1` a `10`), `positionKey` (valor válido del enum `TirePosition`, ej. `DI`, `DD`, `E2II`, `E2ID`, `E2DI`, `E2DD` o `E1I`/`E1D` según convención), `side` (`LEFT` | `RIGHT`), `isDual` (`boolean`), `slotOrder` (para ordenar exterior/interior de izquierda a derecha: en izquierda `Externo` primero y luego `Interno`; en derecha `Interno` primero y luego `Externo`).
- **Trazabilidad en `Equipment` (opcional recomendado)**:
  - `axleTemplateId Int?` en `Equipment` para saber qué plantilla originó su configuración (sin impedir editar luego un eje particular si hace falta).

#### Plantillas base iniciales (Seed)

Alineadas con los `EquipmentType` ya existentes en `sae-backend/prisma/seeds-data/equipmentTypes.json` (`Camion`, `Camioneta`, `Tractor`, `Acoplado Rural`, `Acoplado Cerealero`, `Semirremolque`, etc.):

1. **Camión 6x4 — 3 ejes / 10 ruedas** (como la imagen de referencia):
   - Eje 1 (`FRONT`, 2 ruedas simples): Pos. 1 (`DI`, izq) y Pos. 2 (`DD`, der).
   - Eje 2 (`DRIVE`, 4 ruedas duales): Pos. 3 (`E2ID`, izq ext), Pos. 4 (`E2II`, izq int), Pos. 5 (`E2DI`, der int), Pos. 6 (`E2DD`, der ext).
   - Eje 3 (`DRIVE`, 4 ruedas duales): Pos. 7 (`E3ID`, izq ext), Pos. 8 (`E3II`, izq int), Pos. 9 (`E3DI`, der int), Pos. 10 (`E3DD`, der ext).
2. **Camión 4x2 — 2 ejes / 6 ruedas**:
   - Eje 1 (`FRONT`, 2 simples: `DI`, `DD`) + Eje 2 (`DRIVE`, 4 duales: `E2ID`, `E2II`, `E2DI`, `E2DD`).
3. **Camioneta (4x2 / 4x4) — 2 ejes / 4 ruedas**:
   - Eje 1 (`FRONT`, 2 simples: `DI`, `DD`) + Eje 2 (`DRIVE`, 2 simples: `E2I`, `E2D`). *(Opcional: soporte de rueda `SPARE` al pie del chasis si se desea incluir auxilio en futuras iteraciones).*
4. **Acoplado 2 ejes — 8 ruedas (duales)**:
   - Eje 1 (`TRAILER`, 4 duales: `E1ID`, `E1II`, `E1DI`, `E1DD`) + Eje 2 (`TRAILER`, 4 duales: `E2ID`, `E2II`, `E2DI`, `E2DD`).
5. **Acoplado / Semirremolque 3 ejes — 12 ruedas (duales)**:
   - Ejes 1, 2 y 3 (`TRAILER`, 4 duales cada uno: `E1*`, `E2*`, `E3*`).
6. **Tractor Agrícola — 2 ejes / 4 ruedas** *(y variante 6 ruedas con duales traseras)*:
   - Eje 1 (`FRONT`, 2 simples direccionales: `DI`, `DD`) + Eje 2 (`DRIVE`, 2 simples traseras de mayor tamaño visual o 4 duales: `E2I`, `E2D` / `E2ID..E2DD`).

> Nota sobre la convención de numeración y `positionKey`: conservar `DI`/`DD` para el primer eje direccional (`FRONT`) y `E{n}...` para los ejes traseros (o `E1I`/`E1D` en acoplados sin dirección), manteniendo compatibilidad 100% con el enum `TirePosition` de Prisma.

---

### 2.2 Diseño Visual del Diagrama de Chasis (`ChassisAxleDiagram`)

Inspirado en la imagen compartida, pero integrado al sistema de diseño de SAE (`tokens.ts`, `components.ts`, `tire.constants.ts` y shadcn/ui):

- **Estructura vertical central (Chasis)**:
  - Contenedor limpio (`bg-white border border-gray-200 rounded-xl p-6 shadow-sm`) con una barra vertical centrada que representa el larguero/chasis (`w-3.5 rounded-full bg-gray-100 border-2 border-gray-300`), extendiéndose desde el primer eje hasta el último.
  - Indicador sutil superior (`"FRENTE"` / flecha o silueta mínima de cabina/lanza según tipo) para orientar izquierda/derecha de inmediato.
- **Ejes horizontales con color semántico**:
  - Cada fila de eje cruza detrás del chasis central y conecta con las ruedas izquierdas y derechas mediante una barra horizontal:
    - `FRONT` (Delantero direccional): línea amarillo/ámbar (`bg-amber-400`) y ruedas ligeramente inclinadas hacia afuera/dirección (`-rotate-6` / `rotate-6`) como en la imagen.
    - `DRIVE` (Motriz): línea verde corporativa SAE (`bg-primary-500`, `#22c55e`).
    - `TRAILER` / `TAG` (Remolque / Tag): línea `bg-sky-500` / `bg-slate-400`.
  - Etiqueta discreta del eje (`Eje 1 · Delantero`, `Eje 2 · Motriz Dual`, etc.) alineada al costado o en badge superior del bloque para no ensuciar el chasis.
- **Dibujo de cada neumático (SVG top-down)**:
  - Ícono SVG estilizado de neumático con dibujo de banda de rodamiento en tonos `gray-700`/`gray-800` (y variante gris claro punteada cuando no hay neumático montado en la vista de asignación).
  - **Número de posición centrado** sobre el neumático (`1`, `2`, `3`...) en blanco con buena legibilidad.
  - **Indicador inferior / borde de estado** (franja inferior redondeada del neumático, estilo la imagen):
    - En **vista de Plantilla / Configurador**: resalta el tipo de eje/posición y selección al hacer click.
    - En **vista de Asignaciones**:
      - Posición libre: silueta punteada suave (`border-dashed`) con etiqueta `"Sin asignar"` o `positionKey` en gris.
      - Posición ocupada (`IN_USE`): neumático sólido con franja inferior verde `primary-500` (o color de estado/alerta si se integra la última inspección) y debajo el **`serialNumber`** en fuente monospace (`font-mono text-xs font-semibold text-gray-800`, ej. `P40421`) más tooltip con medida/marca/km.
      - Posición seleccionada: `ring-2 ring-primary-600 ring-offset-2` para que el usuario vea claramente sobre qué rueda está operando en `TireActionsPanel`.
- **Orden real de duales**:
  - Lado izquierdo: `[Externo] [Interno]` → barra del eje → chasis.
  - Lado derecho: chasis → barra del eje → `[Interno] [Externo]`.

---

## Parte 3: Plan de implementación

### Fase 0 — Saneamiento de bugs base
- [x] Corregir `TireActionsPanel` (`sae-frontend/components/tire/tire-actions-panel.tsx`) para usar `getOpenByEquipment(selectedEquipment.id)` y manejar `{ data: [...] }` correctamente.
- [x] Eliminar la doble creación de `TireEvent` en `TireAssignmentsService`, `TireRotationsService`, `TireInspectionsService` y `TireRecapsService` (dejar un único `tx.tireEvent.create` atómico dentro de cada `$transaction`).
- [x] En `TireAssignmentsService.mount`, validar que `positionConfigId` no tenga otra asignación abierta (`endDate: null`), que el neumático esté en `IN_STOCK`, y emitir advertencia si en un par dual (`isDual`) la medida (`TireSize`) no coincide con la rueda compañera.
- [x] En `TireRotationsService.create`, reemplazar la sobrescritura de `positionConfigId` por un flujo ledger inmutable: cerrar el `TireAssignment` actual (`endDate`, `kmAtEnd`, acumulando `deltaKm` en `tire.totalKm`) y abrir uno nuevo en la `positionConfigId` destino (`startDate`, `kmAtStart`).
- [x] En `TireRotateDialog`, consultar posiciones y asignaciones abiertas del equipo destino (`formData.toEquipmentId`) cuando sea rotación inter-equipo.
- [x] Unificar la limpieza de `QueryBuilder.buildSpecific` redundante en `equipment-models.service.ts` y `equipment-types.service.ts`.
- [x] Agregar `@UseGuards(JwtAuthGuard, RolesGuard)` y pasar `userId` en `TireAssignmentsController` (y controladores hermanos que hoy dejan `userId` omitido).

> **Notas de implementación Fase 0 (3/12/2026):**
> - Auth ya era global (`APP_GUARD` con `JwtAuthGuard` + `RolesGuard` en `app.module.ts`), por lo que no se repite `@UseGuards`; se agregó el decorador `@CurrentUserId()` (`src/common/decorators/current-user.decorator.ts`) y se propaga `userId` a los eventos de montaje, desmontaje, rotación, inspección y recapado. Se eliminó `TireAssignmentEventsService` (quedó sin uso).
> - `mount` devuelve `{ data, warnings }`; la advertencia de duales con medida distinta se muestra como toast `warning` en el diálogo de montaje (no bloquea).
> - Mejora extra: el diálogo de montaje enviaba `kmAtStart: 0` cuando no se cargaba lectura, lo que inflaba `totalKm` al desmontar; ahora se envía `undefined`.
> - Rotación: el DTO acepta `toPositionConfigId` (preferido, evita ambigüedad por `positionKey`) y `toKmAtStart` (odómetro del equipo destino en rotación inter-equipo, ya que cada equipo tiene su propio odómetro). Se valida que el neumático esté montado, que el destino no esté ocupado y que el origen coincida con `fromEquipmentId`.

### Fase 1 — Esquema Prisma y Seed de Plantillas (Backend)
- [x] Agregar modelos `AxleTemplate`, `AxleTemplateAxle` y `AxleTemplatePosition` en `sae-backend/prisma/schema.prisma`, junto con `axleTemplateId` opcional en `Equipment` y relación opcional con `EquipmentType`.
- [x] Agregar campo opcional `positionNumber Int?` (o derivarlo por orden) en `TirePositionConfig` si se quiere persistir la numeración `1..N` visible en el diagrama, y evaluar restricción única `(axleId, positionKey)` / `(equipmentId, order)`.
- [x] Crear y aplicar la migración Prisma (`prisma migrate dev` + `prisma generate`) sin Docker contra la base local.
- [x] Agregar seed idempotente de las plantillas iniciales:
  - Camión 6x4 (10 ruedas — igual a imagen)
  - Camión 4x2 (6 ruedas)
  - Camioneta (4 ruedas)
  - Acoplado 2 ejes (8 ruedas)
  - Semirremolque 3 ejes (12 ruedas)
  - Tractor Agrícola (4 ruedas, y variante 6 ruedas)

> **Notas de implementación Fase 1 (3/12/2026):**
> - Migraciones `20261203120000_add_axle_templates` y `20261203121000_unique_equipment_axle_order`, aplicadas con `prisma migrate deploy` (`migrate dev` no corre en entorno no interactivo; el SQL se generó con `prisma migrate diff --from-config-datasource` y se verificó que no queda drift).
> - `AxleTemplatePosition.positionKey` usa el enum `TirePosition` (no `String`), así las plantillas no pueden generar claves inválidas. Se descartó `slotOrder`: `positionNumber` (1..N, frente→atrás, Izq Ext → Der Ext) ya define el orden físico dentro del eje. No se cachea `wheelCount` total en la plantilla; se deriva de sus ejes.
> - Restricciones únicas: `(axleId, positionKey)` en `TirePositionConfig`, `(equipmentId, order)` en `EquipmentAxle` (los duplicados ahora devuelven 409 vía `PrismaExceptionFilter`), `(templateId, order)` y `(templateAxleId, positionKey)` en plantillas. Borrado en cascada plantilla → ejes → posiciones; `Equipment.axleTemplateId` y `AxleTemplate.equipmentTypeId` con `SET NULL`.
> - La migración rellena `positionNumber` de las 52 posiciones existentes. En la base de prueba se eliminó el eje duplicado `order = 1` del equipo 6 (eje 14 y posiciones 39/40, sin asignaciones) a pedido del usuario, para poder aplicar la restricción única.
> - Seed: `prisma/seeds/axle-templates.ts` (7 plantillas por `code`: `CAMION_6X4`, `CAMION_4X2`, `CAMIONETA_4`, `ACOPLADO_2E_8`, `SEMI_3E_12`, `TRACTOR_4`, `TRACTOR_6_DUAL`, vinculadas por nombre a `Camion`, `Camioneta`, `Acoplado Rural`, `Semirremolque` y `Tractor`). Se llama desde `seed.ts` y también solo con `npm run prisma:seed:axle-templates`. Si el `code` ya existe no se modifica (respeta ediciones hechas desde la UI).
> - Pendiente ajeno al plan: `tsx` no está en `devDependencies` (afecta también a `prisma:seed`; hoy funciona con `npx tsx`), y los tests unitarios de Jest fallan con un error ESM preexistente.

### Fase 2 — API NestJS de Plantillas y Aplicación a Equipos (Backend)
- [x] Crear módulo `axle-templates` en `sae-backend/src/modules/equipment/axle-templates/` con DTOs validados, CRUD completo (con soft delete) y protección JWT + Roles.
- [x] Implementar endpoint transaccional `POST /api/axle-templates/:id/apply/:equipmentId` (o `POST /api/equipments/:id/apply-axle-template`):
  - Verifica existencia de plantilla y equipo.
  - Si el equipo ya tiene ejes configurados: rechaza si algún eje tiene `TireAssignment` abierto (`endDate: null`) o si `replaceExisting !== true`.
  - Si `replaceExisting === true` y no hay asignaciones (o cerrando/validando historial según corresponda — si hay historial histórico `TireAssignment` cerrado, definir si se desactivan/archivan o si sólo se permite reemplazar cuando no hay asignaciones previas para proteger FK `positionConfigId`), crea en `$transaction` los `EquipmentAxle` y `TirePositionConfig` clonados de la plantilla y guarda `equipment.axleTemplateId`.
- [x] Exportar OpenAPI (`npm run openapi:export`) y regenerar tipos frontend si corresponde (`npm run openapi:types`).

> **Notas de implementación Fase 2 (3/12/2026):**
> - Módulo `src/modules/equipment/axle-templates/` registrado en `EquipmentModule`. Endpoints: `GET /api/axle-templates` (paginado, `q`, `equipmentTypeId`, `deleted`; incluye ejes, posiciones, tipo de equipo y `_count.equipment`), `GET /:id`, `POST`, `PUT /:id`, `POST /:id/duplicate`, `POST /:id/apply/:equipmentId` (body `{ replaceExisting?: boolean }`), `DELETE /:id` (soft delete) y `PATCH /:id/restore`. Lectura para cualquier usuario autenticado; escritura y aplicación sólo `ADMIN` (igual que `equipment-axles`).
> - Alta/edición: los ejes y posiciones se envían en orden físico (ejes de adelante hacia atrás, posiciones de izquierda a derecha); el servidor deriva `order`, `wheelCount` y `positionNumber`, y rechaza `positionKey` repetidas en la plantilla. En `PUT`, si se envía `axles`, se reemplaza toda la estructura.
> - **Decisión sobre equipos con historial:** al aplicar con `replaceExisting`, se rechaza (409) si hay neumáticos montados **o** si alguna posición tiene asignaciones históricas cerradas, para no romper la FK de `TireAssignment` ni la trazabilidad de km por posición. En esos casos se ajustan los ejes manualmente. Mejora futura posible: archivar ejes (`isActive` en `EquipmentAxle`) en lugar de bloquear.
> - Extra: `equipment-axles` ahora ordena las posiciones por `positionNumber` y renumera el equipo al crear un eje manual (`position-numbering.ts`, compartido).
> - Verificado contra la base de prueba con un script directo sobre el servicio (aplicar, rechazo sin `replaceExisting`, reemplazo, duplicar, editar estructura, clave repetida → 400, soft delete → 404); los datos de prueba se borraron. No se probó vía HTTP (los tests e2e/Jest tienen el error ESM preexistente) ni el caso con historial (la base no tiene asignaciones). `openapi.json` y `sae-frontend/lib/api/schema.d.ts` regenerados.

### Fase 3 — Componente Visual `ChassisAxleDiagram` (Frontend)
- [x] Crear componente reutilizable `ChassisAxleDiagram` (`sae-frontend/components/tire/chassis-axle-diagram.tsx`) con:
  - Chasis vertical central, líneas horizontales por eje según `AxleType` (`FRONT` ámbar con inclinación de ruedas, `DRIVE` verde `primary-500`, `TRAILER`/`TAG` azul/slate).
  - SVG de neumático top-down con número de posición (`1..N` o `positionKey`), franja inferior de estado y código/serie debajo de la rueda.
  - Ordenamiento correcto de duales (`Externo`/`Interno` a la izquierda e `Interno`/`Externo` a la derecha) sin duplicar `INNER`/`OUTER`.
  - Soporte de modo **solo vista/selección de plantilla** (preview) y modo **operativo** (mostrar neumáticos montados, libres, seleccionados, tooltip con medida/marca/km).
- [x] Reemplazar o actualizar `AxleDiagram` en `/equipments/[id]/axle-configurator` y `/tires/assignments` para usar la nueva vista de chasis.

> **Notas de implementación Fase 3 (3/12/2026):**
> - `components/tire/chassis-axle-diagram.tsx`: modelo de entrada genérico (`ChassisAxle`/`ChassisSlot`) con adaptadores `chassisFromEquipment` y `chassisFromTemplate`; tamaños `md` (operativo/configurador) y `sm` (miniatura de tarjetas). Modo `operational` recibe `getSlotState` (montado, serie bajo la rueda, tooltip con marca/modelo/medida/km/recapados, color de franja). Accesible: cada rueda es un botón con `aria-label`/`aria-pressed` y foco visible.
> - Orden físico centralizado en `lib/utils/axle-layout.ts` (`slotSideOf`, `physicalSlotRank`, `sortSlots`, `buildAxleSlots`); deduce el lado desde la clave cuando `side` es `INNER`/`OUTER`, lo que elimina la duplicación del bug #5. Se eliminó `tire-axle-diagram.tsx` (sin usos).
> - El configurador manual de eje ahora genera las claves con `buildAxleSlots` (DI/DD en el eje 1 direccional, duales Ext/Int en orden físico) y regenera al cambiar orden/tipo.
> - Franja de salud: hoy verde = montado; `health: "warn" | "bad"` queda listo para conectar la última inspección (requiere exponer `treadDepth`/presión en `GET /tires/assignments/open`).

### Fase 4 — Administración de Plantillas y Flujo de Asignación en Frontend
- [x] Crear servicio `axle-templates.service.ts` y hooks en `useEquipments.ts` (o `useAxleTemplates.ts`).
- [x] Crear pantalla de administración de plantillas (ej. `/equipments/axle-templates` accesible desde menú de Equipos/Neumáticos):
  - Listado con tarjetas que muestran una **mini-previsualización del diagrama** de cada plantilla (Camión, Camioneta, Acoplado, Tractor), cantidad de ejes y ruedas.
  - Crear / editar / duplicar plantilla con constructor interactivo de ejes + preview en vivo con `ChassisAxleDiagram`.
- [x] Actualizar `/equipments/[id]/axle-configurator` para ofrecer como flujo principal:
  - **"Elegir plantilla"** (lista de plantillas con preview visual, resaltando la sugerida según el tipo del equipo + botón **"Aplicar al equipo"**).
  - Mantener la opción de ajuste manual por eje debajo o en pestaña secundaria para casos especiales.
  - Acceso directo **"Ir a asignar neumáticos"** (`/tires/assignments?equipmentId=...` o `/equipments/[id]/tires`) una vez aplicada la plantilla.
- [x] Actualizar `TireAssignmentsContainer` para aceptar `?equipmentId=` por query param y preseleccionar el equipo al venir desde el configurador.

> **Notas de implementación Fase 4 (3/12/2026):**
> - `lib/api/equipments/axle-templates.service.ts` + `lib/hooks/useAxleTemplates.ts` (incluye `invalidateEquipmentAxleQueries`). Se corrigió de paso la invalidación de `useCreateAxleWithPositions`, que usaba claves que no coincidían con las consultas y no refrescaba el diagrama tras crear un eje.
> - `/equipments/axle-templates`: tarjetas con miniatura del chasis, búsqueda, "Mostrar eliminadas", crear/editar (diálogo con constructor de ejes 2 simples / 4 duales, reordenar, hasta 4 ejes por el enum `E1..E4`, vista previa en vivo), duplicar, eliminar (soft) y restaurar. Acciones sólo para `ADMIN`. Acceso desde la tarjeta "Plantillas de Ejes" en `/equipments` (antes "Configurador de Ejes" apuntaba al listado).
> - `/equipments/[id]/axle-configurator`: diagrama actual + pestañas "Desde plantilla" (sugeridas primero según `EquipmentType`, confirmación al reemplazar) y "Ajuste manual"; botón "Asignar neumáticos" → `/tires/assignments?equipmentId=…`.
> - `/tires/assignments` preselecciona el equipo con `?equipmentId=` (con `Suspense` por `useSearchParams`).
> - Extra: `/equipments/[id]/tires` ignoraba el envoltorio `{ data }` y siempre mostraba "No hay neumáticos instalados"; corregido.

### Fase 5 — Pruebas y Verificación
- [x] Probar creación y edición de plantillas desde la UI.
- [x] Probar aplicación de plantilla a equipos de cada tipo (Camión, Camioneta, Acoplado, Tractor).
- [x] Probar flujo completo en `/tires/assignments`: montar neumático en posición → verificar `serialNumber` bajo la rueda → inspeccionar → rotar → desmontar → verificar `TireEvent` sin duplicados.
- [x] Ejecutar `npm run typecheck` y `npm run lint` en `sae-frontend` y tests/build en `sae-backend`.

> **Notas de verificación Fase 5 (3/12/2026):**
> - Plantillas (UI): crear, editar (cambio de ejes y limpiar campos), duplicar, eliminar y restaurar.
> - Aplicación: CN10 (Camión) con `CAMION_4X2` desde la UI. Por API se aplicó la plantilla sugerida a un equipo sin ejes de Camión (`CAMION_6X4`), Camioneta, Acoplado Rural, Semirremolque y Tractor (`TRACTOR_6_DUAL`). En todos los casos, posiciones 1..N en orden físico. Reaplicar sin `replaceExisting` → 409. Esos cinco equipos se revirtieron a "sin ejes".
> - Flujo `/tires/assignments` en CN10: montar (serie, medida y km bajo la rueda), inspeccionar, rotar dentro del equipo (cierra la asignación y abre otra; 4.000 km acumulados) y desmontar. Hay un evento por acción, todos con `userId` y sin duplicados.
> - Bugs encontrados y corregidos durante las pruebas:
>   - La rotación fallaba con 500: `tire_events.metadata` era `VARCHAR(191)`. La migración `20261203130000_tire_event_text_columns` pasa `description` y `metadata` a `TEXT`.
>   - `?equipmentId=` no preseleccionaba equipos fuera de los primeros 100 del listado. Ahora se usa `limit: 0` en asignaciones, rotación y configurador.
>   - `mount` no devolvía `warnings` en la respuesta: el aviso de dual con medidas distintas sólo quedaba en el evento. Ahora se devuelve y la UI lo muestra como toast (mensaje en español).
>   - Tras montar o desmontar, la lista de neumáticos `IN_STOCK` quedaba desactualizada. Ahora se invalida `["tires"]`.
>   - Al reabrir el diálogo de montaje sobre la misma posición, el envío fallaba en silencio: el `reset` dejaba vacíos `equipmentId`/`position`. Ahora el formulario se reinicializa al abrir.
>   - Desmontar aceptaba un `kmAtEnd` menor que `kmAtStart`. Ahora el backend responde 400 y la UI envía 0 como "sin lectura".
> - Los datos de prueba (neumáticos QA-00x y plantillas "Prueba QA") se eliminaron. CN10 conserva la configuración `CAMION_4X2`.
> - Jest (unit/e2e) sigue fallando por un error ESM previo, ajeno a este trabajo.
