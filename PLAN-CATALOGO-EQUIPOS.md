# Plan de implementación: catálogo de equipos (Marca → Modelo → Versión)

**Estado:** fases 0 a 5 y 7 completas; falta el deploy a producción (ver abajo) y la fase 6 (opcional)
**Última actualización:** 11 de diciembre de 2026

Se tildan con `[x]` sólo los pasos hechos y verificados.

## Objetivo

Ordenar el catálogo de equipos para que cada dato quede en su lugar:

- **Marca**: Toyota, Scania, John Deere.
- **Modelo**: Hilux, G410, 8345R. Pertenece a una marca y a un tipo de equipo.
- **Versión** (nueva, opcional): 4x2 CS, 4x4 DC SRV, A6X2. Pertenece a un modelo.
- **Equipo**: la unidad física. Tiene su año, patente, chasis, motor, color y
  estado, y apunta a un modelo y, si corresponde, a una versión.

El año deja de estar en el modelo: es un dato de cada unidad.

## Cómo se hace en otros sistemas

- Las guías de precios argentinas (CCA, InfoAuto, El Cero Km) ordenan los
  vehículos por **marca → modelo → versión**. El año es un atributo de la unidad
  o de la cotización, no del modelo.
- El catálogo de EE. UU. (NHTSA vPIC) separa **Make**, **Model**, **Series** y
  **Trim**, y toma el **Model Year** de cada vehículo (lo decodifica del VIN).
- Los sistemas de flotas (Fleetio, UpKeep) guardan año, marca, modelo y versión
  (*trim*) en cada vehículo, y cuelgan de esa combinación los planes de
  mantenimiento del fabricante.

Ninguno guarda un año fijo en el modelo. Cuando interesa saber en qué años se
fabricó una versión, se usa un rango (`yearFrom`/`yearTo`) informativo.

## Situación actual (relevada el 11/12/2026 en la base de desarrollo)

- `EquipmentModel` tiene `name`, `code`, `year`, `description`, `typeId`,
  `brandId`. No hay regla de unicidad por marca y nombre.
- 166 modelos para 129 combinaciones marca + nombre: se creó un modelo por año
  (Aiello SR-310 ×3, John Deere 8335R ×2, DB88 ×2, etc.).
- 68 de 264 equipos tienen un año distinto al de su modelo.
- 30 modelos "NN" sin marca, uno por equipo, sólo para guardar el año.
- 8 modelos sin equipos.
- 4 equipos cuyo `typeId` no coincide con el tipo de su modelo.
- La versión hoy está mezclada en el nombre: "Hilux 4x2" / "Hilux 4x4",
  "Ranger 4x2" / "Ranger Raptor 4x4", "G410 A4X2" / "G410 B4X2" / "G410 A6X2".
- Variantes de escritura del mismo modelo: "EXG 300" / "EXG-300", "X3 M" /
  "X3M40I", "SRC12N2" / "SRC12N2/2012".
- Datos dudosos: "Allochis – Amarok V6" (la Amarok es de Volkswagen).
- `EquipmentModelPart` está vacío (0 filas): cambiar la estructura no afecta
  repuestos.
- `name` es `VarChar(25)`: ya cortó "Barranda Volcable 9.30 (D".

## Diseño propuesto

```prisma
model EquipmentModel {
  id          Int       @id @default(autoincrement())
  code        String?   @unique
  name        String    @db.VarChar(60)
  description String?
  brandId     Int?      @map("brand_id")
  typeId      Int?      @map("type_id")
  isActive    Boolean   @default(true)
  deletedAt   DateTime?

  brand     Brand?               @relation(...)
  type      EquipmentType?       @relation(...)
  versions  EquipmentVersion[]
  equipment Equipment[]
  parts     EquipmentModelPart[]

  @@unique([brandId, name])
}

model EquipmentVersion {
  id          Int       @id @default(autoincrement())
  modelId     Int       @map("model_id")
  code        String?   @unique
  name        String    @db.VarChar(60) // "4x4 DC SRV", "A6X2"
  description String?
  isActive    Boolean   @default(true)
  deletedAt   DateTime?

  model     EquipmentModel @relation(fields: [modelId], references: [id])
  equipment Equipment[]

  @@unique([modelId, name])
  @@map("equipment_versions")
}

model Equipment {
  // ...
  year      Int?                    // año de fabricación de la unidad (sin cambios)
  modelId   Int?
  versionId Int?  @map("version_id") // nueva, opcional
  version   EquipmentVersion? @relation(...)
}
```

Reglas:

- La versión es **opcional**. La mayoría de los implementos agrícolas
  (sembradoras, tolvas, acoplados) no la usan; camionetas y camiones sí.
- Si un equipo tiene `versionId`, la versión tiene que pertenecer a su
  `modelId`. El servicio lo valida y responde 400 si no coincide.
- Al elegir un modelo en el equipo, su tipo y categoría se completan solos
  desde el modelo. Si el usuario cambia el tipo, el modelo se limpia (como
  hoy). El backend valida que `equipment.typeId` = `model.typeId`.
- En listados y encabezados el equipo se muestra como
  `Marca Modelo Versión (Año)`, por ejemplo "Toyota Hilux 4x4 DC (2024)".

## Decisiones (confirmadas el 11/12/2026)

1. **Versión como tabla aparte** (`EquipmentVersion`), no como texto libre.
2. **Sin rango de años en la versión** por ahora. El año queda sólo en cada
   equipo. Se puede sumar `yearFrom`/`yearTo` más adelante.
3. **Plantilla de ejes por versión: más adelante** (fase 6, opcional). La
   sugerencia sigue siendo por tipo.
4. **`Equipment.categoryId` se queda**: se completa desde el tipo y el backend
   rechaza una categoría distinta de la del tipo.
5. **Unificación de modelos:** propuesta en
   [PLAN-CATALOGO-EQUIPOS-PROPUESTA.md](PLAN-CATALOGO-EQUIPOS-PROPUESTA.md),
   pendiente de revisión.

## Fases

### Fase 0 — Confirmar decisiones

- [x] Decisiones 1 a 4 confirmadas.
- [x] Propuesta de unificación aprobada tal como estaba (11/12/2026).

### Fase 1 — Esquema y migración

- [x] Crear `EquipmentVersion` con `@@unique([modelId, name])`.
- [x] Agregar `Equipment.versionId` (opcional, con índice).
- [x] Ampliar `EquipmentModel.name` a `VarChar(60)`.
- [x] Migración `20261211120000_add_equipment_versions`.

### Fase 2 — Limpieza y unificación de datos

- [x] Tabla de propuesta:
      [PLAN-CATALOGO-EQUIPOS-PROPUESTA.md](PLAN-CATALOGO-EQUIPOS-PROPUESTA.md).
- [x] Script temporal en una transacción, con simulación previa: unificó
      duplicados, creó las versiones, movió los equipos y **borró** (no soft
      delete) los modelos sin uso. Respaldo previo de `equipment_models` y de
      `equipment.model_id` en JSON.
- [x] Conese: el modelo "Rural" se dividió en "Tanque Rural" (Tanque Agua) y
      "Acoplado Rural" (Acoplado Rural), porque la regla de nombre único no
      permite dos "Rural".
- [x] Verificado: 119 modelos, 18 versiones, 264 equipos con año, 30 sin
      modelo, 0 duplicados, 0 tipos distintos, 0 versiones ajenas.
- [x] Corrección: el script de desarrollo dejó dos Scania G410 (F2ID49 y
      R0JNND) como B4X2 en lugar de A4X2 y A6X2; se corrigieron a mano. La
      migración de datos para producción no tiene ese error.
- [x] Migración de datos por nombres para producción (ver "Deploy a
      producción"); en desarrollo sumó las versiones detalladas (27 en total)
      y BMW X1.

### Fase 3 — Quitar el año del modelo y fijar reglas

- [x] Migración `20261211130000_equipment_model_unique_name_drop_year`.
      MySQL permite repetir nombres con `brandId` nulo: el servicio lo valida.

### Fase 4 — Backend

- [x] Módulo `equipment-versions`: `GET /equipment-versions?modelId=`,
      `GET /equipment-versions/by-model/:modelId`, alta, renombre y baja
      (ADMIN). 409 por nombre repetido o versión en uso.
- [x] Modelos sin `year`, `name` máx. 60, 409 por nombre repetido en la marca
      o modelo en uso; incluyen versiones y `_count.equipment`.
- [x] `Equipment`: `versionId`, validación de versión, tipo y categoría
      (`resolveCatalog`), `version` en las respuestas, filtros `versionId` y
      `versionName`, orden por `version`.
- [x] `openapi:export` y `openapi:types`; seed y exports con versiones.

### Fase 5 — Frontend

- [x] `/equipments/models`: columnas Versiones y Equipos en lugar de Año.
- [x] Diálogo de edición del modelo con alta, renombre y baja de versiones.
- [x] Formulario de equipo con selector de versión dependiente del modelo
      (el flujo ya pide categoría y tipo antes del modelo; el backend los
      completa si faltan).
- [x] Versión en el listado (columna con filtro), detalle y subtítulo.

### Fase 6 — Opcional: plantilla de ejes sugerida por versión

- [ ] `EquipmentVersion.axleTemplateId` y sugerencia en la pestaña de ejes.

### Fase 7 — Verificación y documentación

- [x] Backend: `tsc --noEmit`, `build`, `lint:check` (0 errores).
- [x] Frontend: `typecheck` y `eslint` de los archivos tocados (0 errores).
- [x] Navegador: búsqueda por marca, diálogo con versiones, alta, renombre y
      duplicado (409) de versión; alta y edición de un equipo con versión;
      filtro por versión. Datos de prueba borrados.
- [x] API, con un modelo, una versión y un equipo de prueba (borrados al
      final): 409 por modelo y versión repetidos y por borrar un modelo o
      versión en uso; 400 por versión de otro modelo, versión sin modelo, tipo
      distinto del modelo y categoría distinta del tipo; el alta sin tipo los
      completa desde el modelo; quitar el modelo quita la versión.
- [x] `README.md` (raíz, backend y frontend), `CLAUDE.md` y `ESTADO-ACTUAL.md`.

## Deploy a producción

La unificación de la fase 2 se hizo en desarrollo con un script por ids. En
producción la hace la migración de datos
`20261211125000_unify_equipment_models`, que trabaja por **nombres** (marca +
modelo) y queda entre las otras dos:

1. `20261211120000_add_equipment_versions`: tabla de versiones.
2. `20261211125000_unify_equipment_models`: unificación de datos.
3. `20261211130000_equipment_model_unique_name_drop_year`: quita el año del
   modelo y agrega la regla de nombre único por marca.

Qué hace la migración de datos: variantes de escritura (EXG 300, SRC12N2/2012,
Barrandas 4 Eje), modelo + versión separados del nombre (Hilux, Ranger,
Scania, BMW, Amarok, que pasa a Volkswagen), BMW 483-X125I → X1 xDrive25i,
modelos "NN" → equipos sin modelo, **cualquier** modelo repetido (misma marca
y nombre; queda el de más equipos), Conese "Rural" dividido, versiones
detalladas tomadas de la descripción del equipo (Hilux "4x2 CS DX 2.4 TDI
6MT", F100, Ranger, Amarok) y códigos "NNxxx" vaciados.

Probada sobre una copia con el estado previo (respaldo JSON del 11/12): 166 →
119 modelos, 27 versiones, 264 equipos con año, 0 tipos distintos, 0 versiones
ajenas, mismo resultado que desarrollo equipo por equipo y una segunda pasada
sin cambios. En desarrollo se aplicó con `prisma migrate deploy` después de
las otras dos (es idempotente).

Pasos para producción:

1. **Respaldo** de la base antes del deploy.
2. Los modelos que se carguen en producción antes del deploy no se pierden: si
   repiten marca y nombre, se juntan; si no, quedan como están. Conviene
   asignar modelos existentes y no crear uno por año.
3. Deploy normal (`prisma migrate deploy` aplica las tres en orden).
4. Verificar: `SELECT brand_id, name, COUNT(*) FROM equipment_models GROUP BY
   brand_id, name HAVING COUNT(*) > 1` vacío, y revisar `/equipments/models`.
5. Si la migración de datos falla (por ejemplo, un modelo repetido con
   repuestos asignados), Prisma la marca como fallida: corregir el dato,
   `prisma migrate resolve --rolled-back 20261211125000_unify_equipment_models`
   y volver a correr el deploy. Restaurar el respaldo si algo quedó a medias.

## Archivos afectados (relevados)

- Backend: `prisma/schema.prisma`, `src/modules/equipment/equipment-models/*`,
  `src/modules/equipment/dto/create-equipment.dto.ts`,
  `dto/equipment-query.dto.ts`, `entities/equipment.entity.ts`,
  `equipment.service.ts`, `prisma/seed.ts`, `prisma/exports.ts`.
- Frontend: `app/equipments/models/*`, `app/equipments/[id]/*`,
  `components/forms/equipment-model-form.tsx`,
  `components/forms/equipment-form.tsx`,
  `components/equipment/equipment-model-dialog.tsx`,
  `lib/api/equipments/equipment-models.service.ts`, `lib/hooks/useEquipments.ts`,
  `lib/types/domain/equipment.ts`, `lib/validations/equipment.ts`.
- Nuevos: `sae-backend/src/modules/equipment/equipment-versions/`,
  `sae-frontend/lib/api/equipments/equipment-versions.service.ts`,
  `sae-frontend/components/equipment/equipment-versions-editor.tsx`.

## Fuentes

- NHTSA vPIC (Make, Model, Series, Trim, Model Year): https://vpic.nhtsa.dot.gov/api/
- Fleetio, decodificación de VIN (year, make, model, trim): https://www.fleetio.com/features/vin-decoding
- DOE, campos de un sistema de gestión de flotas: https://www.energy.gov/femp/articles/fleet-management-information-system-data-fields-checklist
- Guía de precios El Cero Km (marca, modelo, versión): https://elcerokm.com/guia-de-precios
