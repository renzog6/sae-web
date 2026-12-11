# Plan de implementación: archivos de equipos

**Estado:** fases 0 a 4 hechas en el repositorio; falta desplegar en producción y elegir el destino de la copia fuera del servidor
**Última actualización:** 11 de diciembre de 2026

Se tildan con `[x]` sólo los pasos hechos y verificados.

## Objetivo

Adjuntar archivos a cada equipo: título del automotor, factura de compra, fotos,
póliza de seguro, VTV/RTO, manuales, etc. Cada archivo tiene un tipo, una
descripción y quién lo subió, y se lista, descarga y previsualiza desde una
pestaña **Documentos** del detalle del equipo.

Además, ordenar el almacenamiento para que los archivos se respalden y se
puedan mover de servidor sin tocar la base.

## Situación actual (relevada el 11/12/2026)

### Lo que ya existe

- Módulo genérico `sae-backend/src/server-files/`, usado por la pestaña
  Documentos del empleado (`sae-frontend/app/employees/[id]/documents/page.tsx`).
  - Modelo `ServerFile` con relaciones opcionales `employeeId` y `companyId`,
    borrado lógico (`isActive`, `deletedAt`) y auditoría en `DocumentAuditLog`.
  - Patrón estrategia por entidad (`StorageStrategy` + `StorageFactory`).
    `ServerFileType` ya tiene `EQUIPMENT` comentado "para uso futuro".
  - Endpoints: `GET /server-files?employeeId=`, `POST /server-files/upload`
    (multipart, 10 MB, lista blanca de MIME y extensión), `GET /:id/download`,
    `DELETE /:id` (ADMIN, lógico), `GET /audit` (ADMIN).
  - Control de acceso por empresa (`findOneForUser`): ADMIN ve todo; el resto,
    sólo archivos de su empresa.
- Frontend: `ServerFilesService` + `useServerFiles` (subida, descarga,
  previsualización en pestaña nueva).
- `Equipment` no tiene ninguna relación con archivos.
- `CashDocument` (tesorería) ya tiene una forma más completa: `kind`,
  `storagePath`, `sha256`, `uploadedById`. Conviene alinear `ServerFile` con eso.

### Cómo se guardan hoy

- En disco: `sae-backend/storage/uploads/employees/<apellido>_<nombre>_<dni>/<timestamp>-<random>.<ext>`.
  En producción, `./sae-data/backend-data` se monta en `/app/storage`.
- En la base, `path` guarda la ruta **relativa al cwd del proceso**
  (`storage/uploads/employees/...`).
- Base de desarrollo: 1 registro en `server_files`, 3 archivos en disco
  (2 huérfanos, uno de ellos un `.sh` subido antes de la lista blanca).

### Problemas que conviene corregir antes de sumar equipos

1. **Los archivos no tienen backup.** `sae-data/backup/backup.sh` sólo hace
   `mysqldump`. Si se pierde `sae-data/backend-data`, se pierden los archivos y
   quedan registros apuntando a nada.
2. **La ruta depende del cwd y del layout.** Mover la carpeta de storage o
   correr el backend desde otro directorio rompe todas las descargas.
3. **La carpeta usa datos mutables** (nombre y DNI). Si se corrige el nombre del
   empleado, los archivos nuevos van a otra carpeta. Para equipos sería peor:
   la patente y el nombre cambian o están vacíos.
4. **El tipo se valida por lo que declara el navegador** (`file.mimetype`), no
   por el contenido real del archivo.
5. **Sin hash ni autor:** no se detectan duplicados ni se sabe quién subió qué.
6. **Archivos huérfanos:** si falla el insert o queda basura en `temp/`, el
   archivo queda en disco sin registro.

## Dónde guardar los archivos

| Opción | Backup | Migrar de servidor | Costo | Veredicto |
| --- | --- | --- | --- | --- |
| BLOB en MySQL | Un solo dump, pero enorme y lento; cada backup copia todo otra vez | Viaja con la base | Ninguno | No: infla el dump diario y la retención |
| **Disco local, carpeta única** | Copia incremental de una carpeta de archivos inmutables (rsync/restic) | Copiar la carpeta y apuntar `STORAGE_ROOT` | Ninguno | **Recomendado ahora** |
| MinIO / S3 | Versionado y réplica del proveedor | Cambiar credenciales | Un servicio más (MinIO) o pago (S3) | Más adelante, si hace falta |

**Recomendación:** seguir en disco, pero con reglas que hagan fácil el backup y
la migración, y con una interfaz de almacenamiento que permita pasar a
MinIO/S3 sin tocar la base ni los módulos:

- **Una sola raíz configurable**, `STORAGE_ROOT` (default: `./storage/uploads`,
  igual que hoy). Todo lo subido vive debajo.
- **La base guarda una clave relativa a esa raíz**, no una ruta del sistema:
  `equipments/412/9f1c…e2.pdf`. Mover el storage = copiar la carpeta y cambiar
  la variable. Pasar a S3 = la misma clave como *object key*.
- **Carpetas por id, no por nombre:** `equipments/<id>/`, `employees/<id>/`.
  Los nombres legibles quedan en la base (`filename`, `description`).
- **Archivos inmutables:** nombre UUID, nunca se sobrescriben ni se renombran.
  Eso hace que el backup incremental sea trivial (sólo copia lo nuevo).
- **Borrado lógico** como hoy; una purga física opcional para ADMIN después de
  N días, si alguna vez hace falta espacio.

### Backup de archivos

- Sumar al servicio `sae-backup` una copia de `sae-data/backend-data`:
  primero el `mysqldump`, después `rsync` (o `restic`, con deduplicación y
  retención) de los archivos. En ese orden, todo registro del dump tiene su
  archivo en la copia; un archivo sin registro es inofensivo.
- Llevar la copia fuera del servidor (otro disco, NAS o bucket). Un backup en
  el mismo disco no cubre una falla del disco.
- Un script `scripts/storage-check.ts` que compare base y disco: registros sin
  archivo (grave) y archivos sin registro (limpiables). Sirve para verificar
  restauraciones.

## Diseño propuesto

### Esquema

Extender `ServerFile` en lugar de crear una tabla aparte: se reutilizan
endpoints, permisos, auditoría y la pantalla de empleados.

```prisma
enum ServerFileCategory {
  TITLE              // Título del automotor
  PURCHASE_INVOICE   // Factura de compra
  PHOTO
  INSURANCE          // Póliza / certificado de seguro
  TECHNICAL_INSPECTION // VTV / RTO
  MANUAL
  CONTRACT
  OTHER
}

model ServerFile {
  // …campos actuales…
  category     ServerFileCategory @default(OTHER)
  storageKey   String?   @db.VarChar(500) // relativa a STORAGE_ROOT; reemplaza a `path`
  sha256       String?   @db.Char(64)
  uploadedById Int?
  documentDate DateTime? @db.Date   // fecha del documento (factura, póliza)
  expiresAt    DateTime? @db.Date   // vencimiento (seguro, VTV); opcional

  equipmentId  Int?
  equipment    Equipment? @relation(fields: [equipmentId], references: [id], onDelete: Restrict)
  uploadedBy   User?      @relation(fields: [uploadedById], references: [id], onDelete: SetNull)

  @@index([equipmentId])
  @@index([category])
}
```

- `DocumentAuditLog` suma `equipmentId`.
- `Equipment` suma `files ServerFile[]` y, opcional (fase 5),
  `coverFileId Int?` para la foto principal.
- `onDelete: Restrict` en equipo: los equipos se borran lógicamente; no se
  quiere perder documentación por un borrado físico.
- Backfill de la migración: `storageKey = path` sin el prefijo
  `storage/uploads/`. Los archivos existentes **no se mueven**: su clave vieja
  (`employees/<apellido>_…/x.pdf`) sigue siendo válida. Sólo los nuevos usan
  carpetas por id. Cuando todo use `storageKey`, se elimina `path`.

### Backend

- `StorageDriver` (interfaz: `put`, `getStream`, `exists`, `remove`) con una
  implementación `LocalStorageDriver` que resuelve claves contra
  `STORAGE_ROOT` y rechaza `..` (path traversal). MinIO/S3 sería otra
  implementación.
- `EquipmentFileStrategy`: valida que el equipo exista y no esté borrado,
  devuelve `equipments/<id>` y `{ equipmentId }`.
- `ServerFileType.EQUIPMENT` en el enum y en `StorageFactory`.
- `UploadFileDto` suma `category`, `documentDate`, `expiresAt` (opcionales).
- `upload()`: calcula `sha256`, guarda `uploadedById` (`@CurrentUserId()`),
  valida el contenido real con *magic bytes* (paquete `file-type`) además de
  la extensión, y borra el archivo movido si falla el insert.
- `findAll` acepta `equipmentId` y `category`.
- `resolveOwnerCompanyId` suma la rama de equipo (`equipment.companyId`).
  Un equipo sin empresa: sólo ADMIN.
- `GET /server-files/:id/content`: igual que download pero
  `Content-Disposition: inline`, para previsualizar imágenes y PDF.
- Subida para ADMIN y USER (como empleados); borrado sólo ADMIN.

### Frontend

- Extraer de `app/employees/[id]/documents/page.tsx` un componente
  reutilizable `components/documents/entity-documents.tsx`
  (`entityType`, `entityId`, `categories`), y que empleados lo use también.
- Nueva pestaña **Documentos** en `app/equipments/[id]/equipment-shell.tsx`
  (`/documents`, ícono `Paperclip`) con su `page.tsx`.
- Diálogo de subida: archivo, tipo (select), descripción, fecha del
  documento y vencimiento (sólo para seguro y VTV).
- Lista agrupada o filtrable por tipo; miniaturas para fotos. Como `<img>`
  no manda el header `Authorization`, las miniaturas se piden con `fetch`
  y se muestran con `URL.createObjectURL`.
- `accept` del input igual a la lista blanca del backend (hoy difieren: el
  front no acepta `.xls`, `.xlsx`, `.csv` ni `.webp`).

## Decisiones (confirmadas el 11/12/2026, opciones recomendadas)

Extender `ServerFile`; tipos de documento como enum fijo; se guardan fecha del
documento y vencimiento; la foto principal queda para la fase 5; el límite
sigue en 10 MB; el método de backup se define en la fase 4.

Preguntas originales:

1. ¿Extender `ServerFile` (recomendado) o tabla propia `EquipmentDocument`
   como `CashDocument`?
2. Tipos de documento: ¿enum fijo (recomendado, simple) o catálogo editable
   por ADMIN?
3. ¿Se guardan fecha del documento y vencimiento? Si se guarda el
   vencimiento, más adelante se pueden avisar seguros y VTV por vencer.
4. ¿Foto principal del equipo en el encabezado del detalle?
5. ¿Límite de tamaño? Hoy 10 MB; fotos de celular rondan 3–8 MB.
   Alternativa: comprimir imágenes en el navegador antes de subir.
6. Backup de archivos: ¿`rsync` a otro disco/NAS o `restic` a un bucket?

## Fases

### Fase 0 — Confirmar decisiones

- [x] Responder las decisiones de arriba.

### Fase 1 — Almacenamiento (base para empleados y equipos)

- [x] `StorageDriver` + `LocalStorageDriver` con `STORAGE_ROOT` (default igual
      al actual, sin tocar `.env`).
- [x] Migración: `storageKey`, `sha256`, `uploadedById`, `category`; backfill
      de `storageKey` desde `path`.
- [x] `upload`/`download` usan `storageKey`; hash, autor y *magic bytes*.
- [x] Limpieza de archivos si falla el insert; limpieza de `temp/` viejos.
- [x] `scripts/storage-check.ts` (base ↔ disco).
- [x] Verificar que la pestaña de empleados sigue igual (por API: subir,
      listar y borrar en un empleado).

### Fase 2 — Equipos en el backend

- [x] Migración: `equipmentId` en `ServerFile` y `DocumentAuditLog`,
      `documentDate`, `expiresAt`.
- [x] `EquipmentFileStrategy`, `ServerFileType.EQUIPMENT`, factory.
- [x] Filtros `equipmentId` y `category`; permisos por empresa del equipo.
- [x] `GET /:id/content` (inline).
- [x] `openapi:export` y `openapi:types`.

#### Notas de implementación (fases 1 y 2)

- Una sola migración, `20261211160000_server_files_storage_key_and_equipment`:
  agrega las columnas, copia `path` a `storageKey` sin el prefijo
  `storage/uploads/` (y con `/` en lugar de `\`) y elimina `path`. La API
  ya no expone la clave ni la ruta.
- Carpetas nuevas por id: `employees/<id>`, `companies/<id>`,
  `equipments/<id>`, con nombre UUID. Los archivos viejos no se movieron.
- La estrategia ahora sólo resuelve la entidad (existencia y empresa),
  su carpeta y su relación. Se quitaron los hooks `validateFile` y
  `onUploadComplete`, que estaban vacíos.
- *Magic bytes* con un verificador propio (`utils/file-signature.ts`), sin
  dependencias: `file-type` es sólo ESM y el backend compila a CommonJS. El
  MIME guardado sale de la extensión, no del navegador.
- Nuevo: un usuario no ADMIN sólo sube a entidades de su empresa (antes la
  subida no lo controlaba). Mismo sha256 en la misma entidad: 409.
- Multer entrega el nombre en latin1; se reinterpreta como UTF-8
  (`decodeUploadedFilename`). `Content-Disposition` lleva `filename*` UTF-8 y
  CORS expone ese header. Descargas con `Cache-Control: private, no-store`.
- Frontend: sólo se alinearon tipos (`ServerFile`, `EntityType`) y el
  servicio (filtros `equipmentId`/`category`, campos nuevos en la subida).
- `storage:check` en desarrollo: el registro 1 (`Ficha01.png`, borrado
  lógico) no tiene archivo, y hay tres archivos sin registro, uno `.sh`.
  No se tocaron.

### Fase 3 — Frontend

- [x] Componente `EntityDocuments` y migrar empleados a él.
- [x] Pestaña Documentos del equipo.
- [x] Previsualización de imágenes y PDF.

#### Notas de implementación (fase 3)

- `components/documents/`: `entity-documents.tsx` (lista, filtro por tipo,
  galería, acciones), `upload-document-dialog.tsx` y `file-preview.tsx`
  (miniatura y visor). Utilidades en `lib/utils/server-file.ts`.
- Empleados usa el mismo componente con un solo tipo (`OTHER`): no muestra
  selector ni columna de tipo. La descripción pasó a ser opcional (antes
  pedía 3 caracteres) y su máximo es 191, el del backend.
- Equipos: tipos título, factura, foto, seguro, VTV/RTO, manual y otro.
  La fecha del documento no se pide para fotos; el vencimiento, sólo para
  seguro y VTV. Las fotos van en galería arriba de la tabla.
- Vista previa con `GET /:id/content` pedido con `fetch` (lleva el token) y
  mostrado con una URL `blob:`; el blob queda en la caché de React Query.
- "Por vencer" a 30 días (`EXPIRY_WARNING_DAYS`).
- El botón de quitar sólo se muestra a ADMIN, como exige el backend.
- Miga de pan: se agregó la etiqueta "Documentos" (también corrige la de
  empleados, que decía "Documents").
- Probado en el navegador: subir desde el diálogo, galería, filtro, visor de
  imagen y PDF, aviso "Por vencer", borrar y la pestaña de empleados. Datos de
  prueba borrados.

### Fase 4 — Backup

- [x] Copia de `sae-data/backend-data` en `sae-backup`, después del dump.
- [ ] Copia fuera del servidor (falta elegir destino: otro disco, NAS o
      bucket; el README tiene el comando `rsync -aH`).
- [ ] Probar una restauración en limpio y correr `storage-check` (en
      producción, después del primer backup con la imagen nueva).

#### Notas de implementación (fase 4)

- `sae-data/backup/backup-files.sh`: snapshots diarios en
  `/var/backups/files/<YYYYmmddHHMMSS>/`, espejo del origen sin `temp/`.
  Lo que no cambió respecto del snapshot anterior se enlaza con hardlinks;
  `files/LATEST` apunta al último; retención por fecha del nombre
  (`FILES_RETENTION_DAYS`, 30 días en compose) sin borrar nunca el último.
  Se eligió coreutils en lugar de rsync o restic: no suma paquetes a la
  imagen y se pudo probar acá sin Docker.
- `backup.sh` lo llama después del dump; el correo suma la línea de
  archivos y el asunto empieza con "ERROR archivos" si falló. El proceso
  sale con 1 si la base se respaldó pero los archivos no.
- `start.sh` pasa también las variables `FILES_*` a cron.
- Compose: `sae-backup` monta `./sae-data/backend-data:/data/storage:ro` en
  los tres archivos que lo definen (`docker-compose.yml`,
  `docker-compose.backend.yml`, `docker-compose.mysql-backup.yml`).
- `docker-compose.backend.yml` no montaba el storage en `sae-backend`: los
  archivos subidos se perdían al recrear el contenedor. Se agregó
  `./sae-data/backend-data:/app/storage`. Ese archivo además arranca con
  `prisma db push`, no con `migrate deploy`: no se tocó.
- Probado en Git Bash con una copia del storage: primera corrida, corrida
  sin cambios (hardlinks, 2 enlaces por archivo), alta y baja de archivos
  (el snapshot queda igual al origen), `temp/` excluido, limpieza de
  `.partial` y de snapshots vencidos, y origen inexistente (código 2).
  No se construyó la imagen ni se corrió dentro del contenedor.
- Restauración documentada en el README de la raíz.

### Fase 5 — Opcional

- [ ] Foto principal en el encabezado del equipo.
- [ ] Aviso de documentos por vencer (seguro, VTV).
- [ ] Driver MinIO/S3.

### Fase 6 — Verificación y documentación

- [ ] Backend: `tsc`, `build`, `lint:check`. Frontend: `typecheck`, `eslint`.
      (Hechos para las fases 1 a 3.)
- [ ] Probar en el navegador: subir, listar, previsualizar, descargar y borrar
      en un equipo y en un empleado; usuario no ADMIN de otra empresa no accede.
- [ ] Limpiar los archivos y registros de prueba.
- [ ] `README.md`, `ESTADO-ACTUAL.md`.

## Deploy a producción

- Reconstruir y recrear `sae-backup` (`up --build -d`) para que tome
  `backup-files.sh` y el montaje del storage. Al día siguiente, revisar el
  correo: tiene que incluir la línea "Archivos: …".

- Correr la migración (backfill de `storageKey` incluido) y verificar con
  `storage-check` que todos los registros encuentran su archivo.
- Si se define `STORAGE_ROOT`, que apunte a la carpeta montada
  (`/app/storage/uploads`).
- Activar el backup de archivos y confirmar la primera copia.

## Archivos afectados (relevados)

- `sae-backend/prisma/schema.prisma` (`ServerFile`, `DocumentAuditLog`, `Equipment`, `User`)
- `sae-backend/src/server-files/**` (controller, service, factory, strategies, DTOs, constants)
- `sae-backend/scripts/storage-check.ts` (nuevo)
- `sae-data/backup/backup.sh`, `docker-compose.mysql-backup.yml`
- `sae-frontend/app/employees/[id]/documents/page.tsx`
- `sae-frontend/app/equipments/[id]/equipment-shell.tsx`, `app/equipments/[id]/documents/page.tsx` (nuevo)
- `sae-frontend/components/documents/entity-documents.tsx` (nuevo)
- `sae-frontend/lib/api/server-files/server-files.service.ts`, `lib/hooks/useServerFiles.ts`, `lib/types/domain/server-file.ts`
