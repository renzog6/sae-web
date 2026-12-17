# Estado actual del proyecto SAE

**Última actualización:** 17 de diciembre de 2026 (reclasificación de categorías y tipos de equipo; antes: empresas propias, titulares de equipos, empresa activa por usuario y rubros como etiquetas, `PLAN-TERCEROS.md` fases 1 a 3; antes: servidor MCP desplegado en producción y usado por Hermes; bloqueo de usuarios inactivos y sin hash de contraseña en `/users`; antes: servidor MCP `sae-mcp` completo en el repositorio: 21 herramientas de consulta y descarga, Docker y guía de conexión de agentes; antes: plan del servidor MCP y retiro de la skill anterior; antes: compra y venta de equipos: alta, listado e historial; antes: ficha de empresa rediseñada y rutas de contactos/direcciones por empresa; antes: importación de empresas del sistema anterior; antes: sección de Ayuda con guías de uso; antes: catálogo de equipos con versiones y sin año en el modelo; antes: login rehecho; detalle de equipo con encabezado, pestañas e historial; antes: roles en las escrituras del CRUD genérico y de documentos; detalle de empleado: seis pestañas alineadas; antes: Node 26.15.0 y npm 12.2.3, tablas fases 0 a 6, limpieza de planes, skill de Hermes y CI)

Este documento es la referencia operativa vigente del repositorio `sae-web`.

## Stack actual

### Backend (`sae-backend`)

| Componente | Versión |
|---|---|
| NestJS | 12.3.2 |
| TypeScript | 6.0.3 |
| Node.js | 26.15.0, npm 12.2.3 |
| Prisma | 7.10.1 con MySQL |
| Express | 5.3.0 |
| Jest | 30.5.2 |
| API | REST únicamente |

### Frontend (`sae-frontend`)

| Componente | Versión |
|---|---|
| Next.js | 16.5.1, App Router y Turbopack |
| React | 19.3.1 |
| TypeScript | 5.x |
| Tailwind CSS | 4.x |
| TanStack Query | 5.x |
| NextAuth | 4.24 |
| Node.js | 26.15.0, npm 12.2.3 |

### Puertos y URLs locales

- Frontend: `http://localhost:3003`
- Backend desarrollo: `http://localhost:3305`
- API pública del frontend: `http://localhost:3305/api`
- Health check: `http://localhost:3305/api/health`
- Swagger: `http://localhost:3305/api/docs`
- MySQL local: `localhost:3306`, base `sae_web`

En Docker/producción el backend usa `3005`; no debe confundirse con el puerto local
de desarrollo `3305`.

## Arquitectura y decisiones vigentes

- El transporte utilizado es REST; GraphQL fue eliminado del frontend y backend.
- El contrato OpenAPI se versiona en `sae-backend/openapi.json`.
- Los tipos del frontend se generan en `sae-frontend/lib/api/schema.d.ts`.
- Monorepo: `sae-backend` y `sae-frontend` viven en el repositorio raíz (ya no son
  submódulos). Su historial de `main` se importó reescrito bajo cada carpeta, así
  que los hashes viejos de backend y frontend citados en este documento
  corresponden a los repositorios originales. Los tags llevan prefijo
  `backend/` o `frontend/`.
- El frontend usa `NEXT_PUBLIC_API_URL=http://localhost:3305/api` en desarrollo.
- Las fechas se almacenan como instantes UTC y se convierten a la zona local en la
  interfaz cuando corresponde, por ejemplo `America/Argentina/Buenos_Aires`.
- La cuenta corriente de cada empleado (sólo ADMIN) se opera desde la ficha,
  `/employees/:id/account`. Es un ledger inmutable: el saldo se calcula, las
  correcciones son reversas y un saldo positivo es lo que la empresa le debe al
  empleado. El sueldo acordado tiene historial por fecha de vigencia.
- La liquidación mensual se hace por empresa en `/payroll` (sólo ADMIN): borrador,
  confirmar (acredita haberes), registrar depósitos, generar pagos en efectivo y
  anular (reversa todo). Sólo se pide la retención alimentaria a los empleados
  marcados en su ficha.
- El efectivo de sueldos y los adelantos de sueldo salen de una caja con una orden
  de pago de Tesorería (`SALARY` o `SALARY_ADVANCE`). Al pagarla, Tesorería debita
  la cuenta del empleado en la misma transacción; la devolución lo reversa. Esos
  movimientos no se reversan desde la cuenta corriente.
- La pestaña «Saldos» de `/payroll` muestra el saldo de todos los empleados de la
  empresa a una fecha, lo exporta a Excel y carga el saldo inicial desde la
  planilla histórica (una hoja por empleado), con vista previa y todo o nada.
- «Importar netos (PDF)» lee el «Resumen de Sueldos» del estudio contable
  (`pdf-parse`) y completa el neto del recibo de cada fila por CUIL o nombre;
  el usuario revisa y guarda.
- El tablero de inicio usa datos reales de `GET /dashboard/summary`. El menú
  lateral queda fijo en escritorio, se contrae a íconos (preferencia en
  `localStorage`) y se agrupa por área en `lib/navigation.ts`.
- Tesorería se opera desde `/treasury`; el backend conserva movimientos
  contabilizados, sus reversas, conciliaciones y recibos PDF como parte del
  historial financiero.
- Los ejes de un equipo se generan desde plantillas (`AxleTemplate`) o se
  ajustan manualmente. Las posiciones tienen `positionNumber` en orden físico. Las
  rotaciones siguen un ledger: cierran la asignación abierta y abren otra. Cada
  operación de neumáticos registra un único `TireEvent` con el usuario.

## Trabajo completado

- **Reclasificación de categorías y tipos de equipo** (17/12/2026):
  - Datos (base de desarrollo, script temporal por nombre): 9 categorías por
    función (Vehículos, Remolques y Acoplados, Maquinaria Agrícola, Labranza
    y Nivelación, Siembra y Aplicación, Cosecha y Poscosecha, Mantenimiento
    de Campo, Maquinaria Pesada, Equipos de Apoyo) y 41 tipos. Se unificaron
    duplicados (Cincel, Niveladora, Tanque Agua/Cisterna, Acoplado Carretón,
    rastras de discos, cabezales) y se corrigieron nombres y tildes.
  - Las variantes que se perdían al unificar pasaron a versión del modelo
    (Maicero, Draper, Excéntrica) o, sin modelo, a la observación del equipo.
  - Listado de equipos y Excel exportado: Categoría antes de Tipo.
  - Semilla de plantillas de ejes: tipos `Camión` y `Acoplado Playo`.
- **Empresas propias, empresa activa y rubros** (16/12/2026, `PLAN-TERCEROS.md`
  fases 1 a 3, sin commitear):
  - `Company.isOwn` marca las empresas del grupo (RCM S.A, Mansilla Edda
    Mónica y Resconi Milton César). Empleados, cajas, órdenes de pago,
    liquidaciones y usuarios sólo aceptan empresas propias.
  - Historial de titulares de equipos (`equipment_ownerships`): tarjeta
    **Titulares** en la ficha, **Cambiar titular** y **Deshacer** (ADMIN).
  - Empresas habilitadas por usuario (`user_companies`) y selector de
    empresa activa en el encabezado (header `X-Company-Id`). Empleados,
    equipos, compras y ventas, tablero, reportes, liquidaciones, Tesorería y
    archivos respetan la empresa activa; un ADMIN con Todas ve todo.
  - Rubros como etiquetas múltiples (`company_business_categories`); se
    eliminaron las subcategorías.
  - Migraciones `20261216100000_company_is_own`,
    `20261216100100_equipment_ownership`, `20261216110000_user_companies`
    y `20261216120000_company_business_categories`, aplicadas en desarrollo.
  - Verificado: tsc, build y lint del backend; typecheck del frontend; MCP
    142/142; API y navegador contra la base de desarrollo (datos de prueba
    borrados).
- **Baja en la lista y el reporte de empleados** (16/12/2026):
  - `/employees/list` tiene la columna **Baja** (fecha de baja, ordenable),
    oculta por defecto.
  - `useDataTable` combina la visibilidad guardada con la inicial: una
    columna nueva conserva su valor por defecto aunque haya preferencias
    guardadas.
  - El reporte `employee_list` suma **Fecha Baja** y **Motivo Baja** (último
    `EmployeeTermination`), sólo para empleados `TERMINATED`.
  - La exportación sigue los filtros de la lista (estado, categoría y
    puesto) y el botón lo dice: "Exportar activos", "Exportar bajas",
    "Exportar todos".
  - Los 6 empleados de baja actuales no tienen registro de
    `EmployeeTermination` (motivo vacío) y 4 no tienen fecha de baja.
- **Servidor MCP desplegado en producción** (16/12/2026):
  - `sae-mcp` corre con `docker-compose.mcp.yml` (backend en
    `sae-backend:3005`).
  - Hermes, en el contenedor `hermes`, está en `sae-network` y consulta SAE
    con su propio usuario de servicio.
  - Notas del despliegue:
    - en `clients.json` va sólo el hash de 64 caracteres, no el token;
    - si `sae-mcp` se reinicia en bucle al conectarse Hermes, éste deja de
      reintentar y hay que pedirle que reconecte (`/reload-mcp` o reiniciar
      Hermes).
- **Acceso de usuarios desactivados y hash de contraseña** (16/12/2026):
  - Login, refresh y `JwtStrategy` rechazan con 401 a los usuarios con
    `isActive = false` o `deletedAt` (`canAuthenticate` en
    `src/auth/auth.service.ts`). El login responde «Invalid credentials»,
    igual que con credenciales inválidas, para no revelar si la cuenta existe.
  - `JwtStrategy` busca al usuario en cada request, sin caché: un access token
    vigente deja de valer al desactivar o dar de baja al usuario.
  - El frontend no necesitó cambios. Ante el 401, `ApiClient` intenta el
    refresh, que también da 401, y cierra la sesión (`signOut` → `/login`).
  - Usuarios: todas las respuestas (listado, detalle, create, update, delete
    y restore) usan `PUBLIC_USER_SELECT` de `users.service.ts`, sin
    `password`. Antes, `DELETE /api/users/:id` y
    `PATCH /api/users/:id/restore` devolvían el hash. La entidad `User` de
    Swagger ya no declara `password`; el OpenAPI no cambia.
  - Dar de baja ahora también desactiva al usuario, y restaurar lo reactiva.

- **Compra y venta de equipos** (`/equipments/transactions`):
  - Alta en una sola pantalla: selector Compra/Venta, equipo y proveedor o
    cliente lado a lado, y fila Fecha | Importe | Moneda | Tipo de cambio.
    Importe con separador de miles es-AR (`components/forms/amount-input.tsx`).
    El TC es obligatorio fuera de ARS y se muestra el equivalente en pesos.
  - El selector sólo ofrece equipos operables (`canTransact`): compra si no
    está activo; venta si está activo y no vendido. Antes listaba todos y la
    segunda compra fallaba con «Equipment already active». Las empresas se
    cargan todas (antes, 100 de 1770). La fecha se envía a mediodía local.
  - Listado: equipo en dos líneas («Camioneta - Toyota» / «Hilux - 2017 -
    patente»), empresa con enlace, importe con su equivalente en pesos y TC.
    El alta es sólo para ADMIN.
  - Ficha del equipo: **Historial › Compras y ventas** muestra importe, TC,
    proveedor o cliente, y los botones Registrar compra / venta
    (`?filter=transactions`, `/new?type=&equipmentId=`). No hay pestaña aparte.
  - Backend: incluye tipo y modelo con marca; Decimals como número;
    `GET /equipment-transactions/by-equipment/:id` devuelve `{ data }`. Mensajes
    en español. La venta se bloquea sólo si la última operación fue una venta.
    `amountARS` se redondea a centavos.
  - Facturas: nueva categoría de documento `SALE_INVOICE` (migración
    `20261212153000_add_sale_invoice_category`). Cada operación trae las
    facturas del equipo de su tipo (`invoices`: compra → `PURCHASE_INVOICE`,
    venta → `SALE_INVOICE`) y se descargan desde el listado (columna Factura)
    y desde el historial (`components/equipment/transaction-invoices.tsx`).
  - Edición y borrado (`/equipments/transactions/[id]/edit`, lápiz en el
    listado, sólo ADMIN): se corrigen fecha, empresa, importe, moneda, TC y
    observación; tipo y equipo quedan fijos. Borrar sólo la última operación
    del equipo, que vuelve al estado previo (columnas `previousStatus` y
    `previousIsActive`, migración
    `20261212160000_equipment_transaction_previous_status`; en operaciones
    anteriores sin ese dato se deduce de la previa). Ambas dejan constancia en
    el historial.
  - Guía nueva `content/help/compra-y-venta-de-equipos.md`.
- **Ficha de empresa** (`/companies/[id]`) rediseñada como las de equipo y
  empleado: encabezado con nombre, CUIT, estado y rubro; nombre en el
  breadcrumb; formulario de datos y tarjetas de Rubro, Direcciones y Contactos
  (`components/companies/company-*-card.tsx`). Guardar se queda en la página
  con aviso; acciones sólo para ADMIN; 404 amable. Quitar el rubro ahora
  persiste (`UpdateCompanyDto.businessCategoryId` acepta `null`). El diálogo
  de contacto ya no ofrece tipos que el backend rechaza (MOBILE, WEBSITE,
  FACEBOOK).
- Backend: nueva ruta `GET /contacts/company/:companyId`;
  `GET /locations/addresses/{company,person,city}/:id` devuelven `{ data }`
  (antes array crudo, y el frontend mostraba siempre "Sin direcciones").
- **Importación de empresas** del sistema anterior (`PLAN-IMPORTACION-EMPRESAS.md`):
  script `sae-backend/prisma/import-companies.ts` (dry-run por defecto,
  `--apply`, `--report`), idempotente por CUIT, sin cambios de esquema. Código,
  IVA y roles del sistema anterior quedan en `Company.information`. Los datos
  (`prisma/seeds-data/companies-import.json`) no se versionan. Aplicado en
  desarrollo y en producción (12/12/2026): 1.767 empresas nuevas, 182
  ciudades y Salta.
- Sección de **Ayuda** (`/help`): guías de uso en Markdown en
  `sae-frontend/content/help/`, versionadas con el código y generadas como
  páginas estáticas al compilar. Índice por módulo con buscador (sin tildes),
  ítem «Ayuda» en el menú y botón **?** en el encabezado que abre la guía de
  la pantalla actual (`lib/help/modules.ts`, `helpSlugFor`) o el índice.
  Primeras nueve guías: primeros pasos, alta y ficha de empleado, vacaciones,
  catálogo y alta de equipos, ejes, alta de neumáticos y montaje/rotación. Se
  agregaron `react-markdown` y `remark-gfm`. Sin cambios de backend.
- Imágenes de Docker más livianas: el frontend usa el servidor standalone de
  Next (28 MB en lugar de copiar 717 MB de `node_modules`) y el backend lleva
  sólo dependencias de producción (`prisma` pasó a `dependencies`, porque
  `migrate deploy` corre al arrancar). `npm ci` con caché de BuildKit en los
  dos. Se corrigió `next.config.ts`: un `module.exports` extra hacía que Next
  ignorara todo menos `allowedDevOrigins` desde el 02/12. Se quitó el bloque
  `headers()` (CORS `*` en `/api/*`), que nunca estuvo activo. Probado sin
  Docker: backend con sólo dependencias de producción y servidor standalone;
  falta el primer build en el servidor.
- Archivos de equipos (`PLAN-EQUIPOS-ARCHIVOS.md`, fases 1 y 2): el backend
  acepta archivos de equipos (`entityType: EQUIPMENT`) con tipo de documento,
  fecha, vencimiento, autor y sha256. El almacenamiento tiene una raíz
  configurable (`STORAGE_ROOT`) y la base guarda claves relativas
  (`storageKey`, migración `20261211160000_server_files_storage_key_and_equipment`
  con backfill desde `path`). Se verifica el contenido por *magic bytes*, se
  rechazan duplicados, se controla la empresa también al subir y no quedan
  archivos sueltos si falla el alta. Nuevo `GET /server-files/:id/content` y
  `npm run storage:check`. Fase 3: pestaña Documentos del equipo y
  componente compartido `EntityDocuments` (también en empleados), con tipos,
  vencimientos, galería de fotos y visor de imágenes y PDF. Fase 4: el
  servicio `sae-backup` suma snapshots diarios de los archivos subidos
  (`backup-files.sh`, hardlinks, 30 días) después del dump; restauración en
  el README. `docker-compose.backend.yml` ahora monta el storage del backend.
- Catálogo de equipos (`PLAN-CATALOGO-EQUIPOS.md`): marca → modelo → versión
  opcional (`EquipmentVersion`); el año queda sólo en cada equipo. Se
  unificaron los modelos de la base de desarrollo (166 → 119, 27 versiones,
  varias tomadas de la descripción del equipo; 30 equipos ex "NN" sin
  modelo). En producción lo hace la migración de datos
  `20261211125000_unify_equipment_models` (por nombres, probada sobre una
  copia; ver "Deploy a producción" en el plan). Marca + nombre de modelo y modelo + nombre
  de versión son únicos. El backend valida versión, tipo y categoría del
  equipo. `/equipments/models` muestra versiones y equipos y edita las
  versiones; el formulario, el listado y el detalle de equipo muestran la
  versión.
- Migración a Next.js 16, React 19, NestJS 12, TypeScript 6 y Node 24.
- Eliminación completa de GraphQL.
- Guards globales y autenticación fail-closed.
- Control de pertenencia para descargas de archivos.
- Validación de MIME y extensiones en subidas.
- Filtrado de documentos por empleado y empresa, con validación de parámetros repetidos o inválidos.
- Descargas de documentos usando el nombre original almacenado.
- Baseline de migraciones Prisma y ejecución con `prisma migrate deploy`.
- CORS restringido mediante `CORS_ORIGINS`.
- DTOs tipados en el CRUD genérico para evitar mass assignment.
- Contrato OpenAPI regenerable y tipos frontend sincronizados.
- `lint:check` del backend sin autofix.
- Corrección de ejemplos Swagger no deterministas producidos por `new Date()`.
- Corrección de la URL local del frontend y conexión con el backend en `/api`.
- Vista canónica de vacaciones en `/employees/:id/vacations`; la ruta histórica redirige a esa vista.
- Información del empleado, exportación del historial y días disponibles integrados en la vista de vacaciones.
- Layout de legajo unificado, sin tarjetas contenedoras duplicadas y con títulos de formulario consistentes.
- Baja laboral de empleados con motivo, fecha efectiva, usuario registrador e historial; conserva el legajo y no incluye recontratación.
- Módulo de tesorería en `/treasury`: cajas y saldos calculados, movimientos de
  ingreso/egreso, pagos a empresas/empleados, transferencias, adelantos,
  rendiciones, devoluciones, reversas y cierres con arqueo.
- Conciliación de adelantos con varias rendiciones, reservas para rendiciones
  presentadas y prevención del doble descuento de caja.
- Recibos PDF internos de ingresos, egresos y ajustes, numerados en
  `cash_receipts` y generados al pedirlos desde la plantilla; descarga
  autorizada por caja. Los comprobantes PDF
  separados para transferencias no están incluidos en esta fase.
- Rediseño de tesorería (fase 6 de `PLAN-TESORERIA-CAJAS.md`):
  - Plantilla `assets/template_recibo_caja.pdf` rehecha: A4 con el recibo
    arriba y campos de formulario que se completan en cada pedido.
  - Los `Decimal` de Prisma se serializan como texto en toda la API.
  - Alta de caja, movimientos, cierre, reversas, transferencias, órdenes y
    rendiciones en diálogos; vista previa del recibo dentro de la app.
  - Exportación a Excel de los movimientos de una caja por rango de fechas, con
    saldo inicial, saldo corrido y totales.
  - Selección de movimientos y descarga de sus recibos unidos en un PDF.
  - Egresos: siempre con categoría (se quitó la finalidad «Otro», que dejaba
    el egreso sin categoría y daba 400); nueva categoría «Donaciones y
    colaboraciones».
  - Los avisos (`sonner`) ahora se ven; el cierre de caja muestra en el
    diálogo qué lo bloquea, por ejemplo un adelanto sin rendir.
  - Nueva rendición sobre un adelanto: corregido el 400 por el empleado que no
    se enviaba. Los errores de validación de toda la API muestran el detalle
    en vez de «Bad Request Exception».
- Plantillas de ejes y neumáticos:
  - Modelo `AxleTemplate` con 7 plantillas base sembradas y un seed
    independiente: `npx tsx prisma/seed-axle-templates.ts`.
  - API `/axle-templates`: CRUD, duplicar, aplicar a un equipo y restaurar.
    Las escrituras son sólo para ADMIN.
  - Pantallas `/equipments/axle-templates` y configurador de ejes por plantilla.
  - Nuevo diagrama de chasis `ChassisAxleDiagram`.
  - `/tires/assignments?equipmentId=` preselecciona el equipo.
- Medidas de neumático por eje:
  - `EquipmentAxle.tireSizeId` y `AxleTemplateAxle.tireSizeId`.
  - Asignación de medidas en bloque y copia desde otro equipo.
  - Filtro `GET /tires?sizeId=`.
  - El diálogo de montaje muestra sólo el stock compatible, con la opción
    "Mostrar otras medidas".
  - Montar otra medida genera un aviso no bloqueante, que queda en el
    `TireEvent`.
- Pantalla de asignaciones:
  - `GET /equipment-axles/summary/equipment`: ocupación y ejes sin medida de
    toda la flota en tres consultas.
  - Columna lateral de equipos que se puede ocultar, con búsqueda, filtros por
    tipo y estado, barra de ocupación y navegación con ↑/↓.
  - Encabezado del equipo con ocupación, medidas por eje y accesos al
    configurador y a sus neumáticos; `?equipmentId=` sincronizado.
  - El diálogo de montaje consulta el stock al abrirse.
- Auxilios:
  - Eje `SPARE` con 1 o 2 posiciones (`SP1`, `SP2`), sin número.
  - Desmontar o rotar desde un auxilio no suma km.
  - Panel "Auxilios" en el configurador, tipo "Auxilio" en plantillas y ajuste
    manual, y ocupación del auxilio aparte en asignaciones.
- Stock de neumáticos:
  - `GET /tires/stock/summary`: stock frente a demanda por medida, con pocas
    consultas agregadas y sin el tope de 100 neumáticos.
  - `/tires/stock` rediseñada: indicadores, búsqueda, filtro por cobertura
    (Faltante, Justo, Cubierto, Sin demanda) y tabla por medida con detalle de
    modelos, neumáticos y equipos con posiciones libres.
- Sueldos y cuentas corrientes del personal, versión 1 (fases A a D):
  - A: sueldo acordado con historial, cuenta corriente con reversas y Excel
    del estado de cuenta.
  - B: liquidación del mes por empresa, registro de depósitos y reportes de
    depósitos (PDF y Excel) y de retenciones alimentarias.
  - C: efectivo de sueldos y adelantos como órdenes de pago de Tesorería.
  - D: saldos iniciales desde la planilla histórica y Excel de saldos;
    importación de netos desde el PDF del estudio contable.
- Herramientas para agentes:
  - `AGENTS.md` en la raíz como guía única para agentes (reglas, servidores,
    flujo de migraciones y contrato API); `CLAUDE.md` sólo lo importa.
  - `sae-backend/scripts/db-query.ts`, para consultas de sólo lectura a la
    base de desarrollo.
  - `sae-mcp/`: servidor MCP `sae` para agentes de IA (TypeScript, SDK MCP v2,
    Streamable HTTP en `POST /mcp`, puerto 8765). Consume sólo la API REST con
    un usuario de servicio por cliente (token Bearer guardado como hash en
    `clients.json`). Fases 1 a 7 hechas en el repositorio:
    - 17 herramientas de sólo lectura: tablero, equipos, neumáticos, empleados
      con vacaciones y novedades, empresas, cajas, documentos y `sae_get`, con
      lista de rutas permitidas y filtrado de datos sensibles.
    - 4 de descarga: PDF de vacaciones, documento, Excel de reportes de
      neumáticos y de movimientos de caja, y comprobante de movimiento. Se
      entregan como enlace `/files/<token>` de un solo uso o como ruta en un
      volumen compartido (modo `path`, para Hermes).
    - Límite de llamadas por cliente, job `mcp-quality` en CI y 142 tests.
    - `sae-mcp/Dockerfile` y `docker-compose.mcp.yml` (red `sae-network`, sin
      puertos publicados). La imagen todavía no se construyó.
    - Guía `sae-mcp/docs/conexion-agentes.md`.
    Plan en `PLAN-MCP-SAE.md`.
  - Exportación a Excel de la vida útil de neumáticos
    (`/tires/reports/export/average-life`): daba 500 porque el servicio no
    devolvía el detalle por neumático. El JSON del reporte no cambia.
- Saneamiento del flujo de neumáticos:
  - Se eliminaron eventos duplicados y se registra el `userId`.
  - Montar valida el estado del neumático y que la posición esté libre.
  - Montar avisa si un par dual tiene medidas distintas.
  - Rotación con ledger.
  - Desmontar rechaza `kmAtEnd < kmAtStart`.
  - Unicidad de ejes por `(equipmentId, order)` y de posiciones por
    `(axleId, positionKey)`.
  - `tire_events.description/metadata` pasan a `TEXT`.
- Node 26.15.0 y npm 12.2.3 en todo el repositorio:
  - `.nvmrc`, `engines` y `packageManager` en las dos apps; `@types/node` 26.
  - Dockerfiles en `node:26.15.0-alpine`. Esa imagen trae npm 11 y ya no
    incluye corepack, así que se instala npm 12.2.3 en lugar de
    `corepack enable`.
  - El CI fija `NODE_VERSION` y `NPM_VERSION` y actualiza npm en cada job.
  - npm 12 bloquea los scripts de instalación de las dependencias. Los
    permitidos quedan en `allowScripts` de cada `package.json`:
    - Backend: `bcrypt`, `prisma`, `@prisma/engines`, `@swc/core` y
      `unrs-resolver`. Se niegan `@scarf/scarf` (telemetría) y
      `@parcel/watcher` (trae binario precompilado).
    - Frontend: `unrs-resolver`. Se niega `msw`, que no se usa.
    - Al agregar o actualizar una dependencia con scripts, revisarla con
      `npm install-scripts ls` y aprobarla con
      `npm install-scripts approve <paquete>`.
  - Verificado localmente:
    - `npm ci` limpio en las dos apps.
    - Backend: `tsc`, `build` y `lint:check`; `bcrypt` carga y Prisma genera.
    - Frontend: `typecheck`, `eslint` y `next build`.
    - Las dos apps funcionan en el navegador contra la base.
  - Docker Compose probado localmente (`sae-mysql`, `sae-backend`,
    `sae-frontend`) con una copia de la base de desarrollo:
    - Las imágenes corren Node 26.15.0 y npm 12.2.3, y `bcrypt` carga.
    - Los tres contenedores quedan `healthy`.
    - Funcionan el login, los listados, el stock de neumáticos y Tesorería.
  - Arreglos encontrados al construir desde Windows:
    - Se agregó `sae-frontend/.dockerignore`. Sin él, la imagen copiaba los
      `node_modules` locales y rompía `next build`, y además metía los `.env*`
      y la carpeta `.next`.
    - Se agregó un `.gitattributes` que fija `*.sh` en LF. Con CRLF fallaban
      `entrypoint.sh` y los scripts de inicio de MySQL.

- Detalle de empleado (`/employees/[id]`), seis pestañas alineadas (10/12/2026):
  - Estructura común: cada pestaña arma sus recuadros con `PanelCard` y usa
    `TabSkeleton`, `QueryErrorState` y `EmptyState`
    (`components/employees/employee-tab.tsx`). El id sale de `useEmployeeId()`
    y el rol de `useIsAdmin()` (`lib/hooks/useEmployeeId.ts`).
  - Layout: el menú marca la pestaña activa, muestra legajo y estado, y ante un
    error de carga lo muestra en vez de un 404.
  - Permisos: Editar y Cuenta corriente sólo aparecen para ADMIN, igual que los
    botones de registrar baja, agregar o editar incidentes y vacaciones. El
    backend ahora exige ADMIN en `PUT /employee-vacations/:id`.
  - Caché: los incidentes refrescan el historial; las vacaciones, el detalle; y
    los domicilios y contactos, la persona y el detalle. Ya no hay `refetch`
    manual. Se corrigió la clave `["employee", id]` de
    `useUpdateEmployeeApplication`, que no existía.
  - Todos los avisos del detalle usan `sonner`. Guardar datos personales o
    laborales ahora avisa, y las fallas de subida o descarga de documentos
    también.
  - Errores corregidos:
    - La pestaña Detalle no mostraba los contactos: `person.contacts` son
      vínculos `{ contact }` (tipo `ContactLink`).
    - Al editar un incidente, el backend rechazaba `createdAt`. Ya no se envía,
      y la fecha de registro queda bloqueada.
    - La fecha de los incidentes en Historial no coincidía con el orden.
    - Al editar días tomados no se contaban los del propio registro como
      disponibles.
    - Borrar la fecha de ingreso rompía el formulario (`toISOString` de una
      fecha inválida).
    - El servicio de historial ocultaba los errores y devolvía una lista vacía.
  - Vacaciones: resumen de días disponibles, asignados y tomados, con el
    detalle por año; sin emojis ni el bloque que repetía los datos del
    empleado.
  - Documentos: tabla `SimpleTable` y confirmación con
    `DeleteConfirmationDialog`.
  - Limpieza: se quitaron `framer-motion` del detalle, los `any` de los
    diálogos y del formulario, y las props muertas. Los hooks
    `createApiHooks` ahora se crean una sola vez por módulo.

- Roles en las escrituras del backend (10/12/2026):
  - `BaseController` exige ADMIN en `POST /`, `PUT /:id`, `DELETE /:id`,
    `PATCH /:id/restore` y `DELETE /:id/force`. Antes, en los 30 controladores
    que lo extienden, cualquier usuario autenticado podía borrar, restaurar o
    borrar definitivamente.
  - Los metadatos de ruta y de `@Roles` viven en la función: un override pierde
    los del padre. Por eso cada override de `create`/`update` sin rol recibió
    `@Roles(Role.ADMIN)`: marcas, unidades, rubros y subrubros, empresas,
    países, provincias, localidades, direcciones (también sus `POST
    person/:personId` y `company/:companyId`), personas, familia (`PUT`),
    contactos (`PUT`), categorías y puestos de empleados, vacaciones (`PUT`),
    categorías, tipos y modelos de equipo, mantenimiento y movimientos de
    equipo (`PUT`). `POST /persons/family` sigue siendo ADMIN+USER.
  - Rubros, subrubros, provincias, localidades y direcciones sobrescribían
    `remove` (y rubros/subrubros también `restore`) sin `@Delete`/`@Patch`, así
    que Nest no registraba la ruta y respondía 404; la pantalla de rubros la
    usa. Se quitaron esos overrides y ahora heredan las rutas, con ADMIN.
  - `server-files`: subir queda para ADMIN y USER, quitar un documento sólo
    para ADMIN. Listar y descargar no cambian.
  - Contrato: aparecen `DELETE /:id` en esos cinco recursos y `PATCH
    /:id/restore` en rubros y subrubros. Tipos del frontend regenerados.

- Login rehecho (10/12/2026):
  - `/login` es una página de servidor (título propio, `noindex`, errores de
    NextAuth por `?error=`) con el formulario en `login-form.tsx`.
  - Vuelve al `callbackUrl` usando sólo su ruta, nunca su origen: NextAuth la
    arma con el host de `NEXTAUTH_URL`, que puede no coincidir con el del
    navegador. Rechaza `//host`, `/\host` y esquemas que no sean http(s).
  - El login sólo exige contraseña no vacía (el largo mínimo se valida al
    crearla). Mensaje genérico ante credenciales incorrectas y otro si no
    responde el servidor; accesibilidad (errores anunciados, botón de mostrar
    contraseña etiquetado, aviso de Bloq Mayús, `autocomplete`).
  - Sin imagen de fondo (se borró `public/images/login-bg.jpg`) ni enlaces
    muertos; usa los colores del tema.

- Detalle de equipo, `/equipments/:id` (10/12/2026):
  - Encabezado común con nombre, estado, tipo · marca · modelo · año y la
    patente, y pestañas Detalle, Ejes, Neumáticos e Historial. "Editar" es un
    botón sólo para ADMIN. `layout.tsx` es de servidor y pone el nombre del
    equipo en el título del navegador (`generateMetadata`); la parte
    interactiva está en `equipment-shell.tsx`.
  - Detalle: agrega marca, empresa, resumen de ejes, ruedas, auxilios y
    plantilla, y fechas de alta y modificación.
  - Editar: el formulario cargaba siempre la empresa 1 (el detalle no traía
    `company`) y, al guardar, movía el equipo de empresa; además guardaba dos
    veces. Corregido.
  - Neumáticos: diagrama de chasis con lo montado y tabla de todas las
    posiciones, con aviso si la medida no coincide con la del eje.
  - Historial (antes vacío): montajes y desmontajes, compras y ventas y alta
    del equipo, con filtros.
  - El breadcrumb muestra el nombre del equipo en lugar del id
    (`useBreadcrumbLabel` en `components/layouts/breadcrumb-labels.tsx`,
    reutilizable por otras páginas).
  - Nuevo y Editar: el selector de modelo muestra "Marca - Modelo", ordenado
    y con búsqueda por marca o modelo.
  - Backend: el detalle incluye `company` y `axleTemplate`; nuevo
    `GET /tires/assignments/equipment/:equipmentId` con todos los montajes del
    equipo (abiertos y cerrados). Contrato y tipos regenerados.

## Verificaciones realizadas

### Backend

- `npm run build`: correcto.
- `npm run lint:check`: correcto.
- 21 pruebas focalizadas del servicio de tesorería y generación/descarga de PDF:
  correctas.
- `prisma validate` y `prisma migrate status`: correctos; la migración de recibos
  está aplicada localmente y `migrate diff` no detecta diferencias.
- OpenAPI regenerado con 190 rutas; tipos sincronizados en el frontend.
- E2E no se volvió a ejecutar en esta entrega; una ejecución anterior no pudo
  abrir puertos por `EACCES` del entorno Windows.
- `/api/health`: responde `200` con MySQL local.
- `/api/docs`: responde `200`.
- Ejes y neumáticos:
  - `nest build` y `tsc --noEmit` correctos.
  - Se aplicaron las migraciones `20261203120000_add_axle_templates`,
    `20261203121000_unique_equipment_axle_order` y
    `20261203130000_tire_event_text_columns` y
    `20261204120000_axle_tire_sizes`.
  - Jest (unit/e2e) falla por un error ESM preexistente, ajeno a este cambio.

- Sueldos fase C (07/12/2026):
  - `tsc --noEmit`, `nest build`, `lint:check` y las pruebas de `payroll.math`
    correctos.
  - Migraciones `20261207210000_restore_equipment_transactions` (crea la tabla
    que faltaba en la base de desarrollo; arreglaba el 500 de
    `/equipments/transactions`) y `20261207220000_add_payroll_cash_payments`
    aplicadas; `migrate diff` queda vacío.
  - Flujo completo probado por API y en el navegador; datos de prueba borrados.

- Sueldos fase D (07/12/2026):
  - `tsc --noEmit`, `nest build`, `lint:check` y 4 pruebas nuevas de
    `employee-account.spreadsheet` correctos. Sin migraciones.
  - Probado en el navegador con `_Empleados_Detalle de Haberes.xlsx` al
    30/11/2026: las 9 hojas coinciden con su empleado y el neto da
    11.282.172,53. Doble carga (409), fecha futura (400), saldos a la fecha y
    Excel probados; datos de prueba borrados.
  - Importación de netos con `RESUMEN CHOFERES.pdf` (11/2026): 9 filas, 8 por
    CUIL y 1 por nombre (Osper: el CUIL de la ficha difiere del PDF), total
    18.683.353,21; 4 pruebas nuevas del parser. Borrador de prueba borrado.
  - Frontend actualizado a Next.js 16.5.1 por aviso de seguridad
    (`next upgrade --agent=security`), con `experimental.agentUpgrade:
    "security"`; `typecheck`, `eslint` y `build` correctos.

### Frontend

- Compra y venta de equipos, probada en navegador contra el backend local:
  listado, alta en ARS y USD (TC, equivalente, validación), filtrado de
  equipos por operación, preselección por URL, historial filtrado, importe
  (tecleo, edición en el medio, punto como coma, pegado en formato en-US),
  descarga de una factura de prueba desde el listado (200) y su botón en el
  historial. Edición (importe, recálculo, fecha) por la UI y borrado por API
  (409 si no es la última; venta borrada → Activo; compra borrada → Retirado).
  Datos, archivos e historial de prueba borrados.
- Ayuda, probada en navegador: índice, buscador, guías con tablas y listas
  anidadas, breadcrumb con el título, 404 para guías inexistentes y botón **?**
  contextual (ejes del equipo, vacaciones del empleado, índice en tesorería).
  `npm run build` genera las nueve guías como páginas estáticas.
- `npm run typecheck`: correcto.
- `npm run lint`: correcto, con advertencias preexistentes no bloqueantes.
- `npm run build`: correcto.
- Listados probados contra el backend local con datos reales.
- Catálogo de equipos, probado en navegador: búsqueda de modelos, versiones
  (alta, renombre, duplicado 409), alta y edición de equipo con versión y
  filtro por versión. Contra la API, con datos de prueba borrados al final:
  409 por nombres repetidos y por modelo o versión en uso; 400 por versión
  de otro modelo, versión sin modelo, tipo y categoría que no coinciden.
- Ejes y neumáticos, probados en navegador contra el backend local:
  - Plantillas: crear, editar, duplicar, eliminar y restaurar.
  - Aplicación de plantillas a Camión, Camioneta, Acoplado, Semirremolque y
    Tractor.
  - Ciclo de neumáticos: montar con aviso dual, inspeccionar, rotar y desmontar.
- Medidas por eje: definirlas y copiarlas entre equipos, filtrar el stock al
  montar, aviso al montar otra medida y plantillas con medidas.
- Pantalla de asignaciones: búsqueda, filtros por tipo y estado, columna
  oculta y recordada, selección por URL y por teclado, y ocupación actualizada
  al montar.
- Auxilios: agregar y quitar, montar, rotar a una rueda y desmontar, con la
  regla de km verificada; validaciones de la API.
- Stock de neumáticos: indicadores, coberturas, búsqueda, filtros y detalle
  por medida, en escritorio y en celular, con datos de prueba ya borrados.
- Tesorería: crear caja, registrar un egreso con su recibo, ver el recibo en la
  app, reversarlo, y los diálogos de órdenes de pago y rendiciones; datos de
  prueba borrados. El recibo se validó con `pypdf` en modo estricto.
- Tesorería, exportación: Excel por rango (saldos de apertura y cierre
  verificados contra la base), rango invertido rechazado con 400, PDF de varios
  recibos (3 páginas) y errores 400/404; selección y diálogo de exportación
  probados en el navegador. Datos de prueba borrados.
- Tablas, fase 0 (`PLAN-TABLAS.md`): los catálogos y selectores que mostraban
  sólo 10 registros ahora cargan todos (Tipos 48, Ciudades 110, Unidades 13,
  Medidas 17, Modelos 166, 68 marcas en el formulario de modelos); 50 por
  página muestra 50 filas; el filtro de estado de Equipos devuelve 264 con
  "Todos los estados" y vuelve a la página 1.
- Tablas, fase 1: `@/components/data-table` probado con una página temporal
  (búsqueda con tildes, orden, filtros, URL, selección, acciones y columnas
  recordadas). Todavía no lo usa ninguna página. `npm run build` compiló y
  listó todas las rutas, pero terminó con error porque Next.js avisa que la
  versión instalada tiene una vulnerabilidad conocida; queda pendiente
  actualizar Next.js y repetir el build.
- Tablas, fase 2: los 16 catálogos usan `@/components/data-table` (orden,
  búsqueda sin tildes, filtros facetados, menú de acciones, columnas
  recordadas, estados de carga, vacío y error con "Reintentar"). Verificado en
  el navegador; la llanta 22,5" se ve bien y la búsqueda de medidas incluye
  alias.
- Tablas, fase 3: `sortBy`/`sortOrder` con lista blanca por servicio (400 si el
  campo no está permitido) en equipos, empleados, empresas, neumáticos y
  transacciones, y filtros por columna que ya no pisan `q`. Corregido el
  filtro `positionId` de empleados, que daba 500. `tsc`, `npm run build`,
  `lint:check`, `openapi:export` y `openapi:types` sin errores.
- Tablas, fase 4: equipos, empleados, vacaciones, empresas, neumáticos y
  transacciones usan la tabla nueva en modo servidor (orden, filtros y
  paginación en el backend, estado en la URL, volver atrás conserva la vista).
  Verificado en el navegador con los conteos de la base.
- Tablas, fase 6: borradas las tablas y hooks anteriores (V1, V2,
  `PaginationBar`, `useServerDataTable`, `EntityErrorState`,
  `EntityLoadingState`).
- Tablas, fase 5: tesorería, sueldos, saldos, historial, vacaciones y cuenta
  del empleado, auditoría de documentos y stock de neumáticos. Los listados
  usan `DataTable`; las vistas con totales, saldos o edición usan
  `SimpleTable` (mismo aspecto, sin orden ni paginación). Se borró la tabla de
  `treasury-ui.tsx`. Verificado en el navegador con datos de prueba de
  tesorería y un borrador de liquidación, borrados después.

- Login, probado con Edge headless sin sesión: escritorio y celular,
  validación de campos, mostrar contraseña, credenciales incorrectas (mensaje
  y contraseña borrada) y `callbackUrl` externo; el filtro de redirección se
  probó con URLs externas, `//host`, `javascript:` y `/login`. No se probó un
  ingreso exitoso.
- Detalle de equipo, probado en el navegador con CN01 y CA02: las cuatro
  pestañas, Editar con la empresa real, título y breadcrumb al navegar. No se
  guardó en Editar ni se vio el Historial con montajes o compras (la base no
  tiene).

### CI

El workflow [.github/workflows/ci.yml](.github/workflows/ci.yml) ejecuta:

- Calidad del backend: Prisma, typecheck, lint sin autofix y build.
- Calidad del frontend: typecheck, lint y build.
- Migraciones y pruebas E2E con MySQL 9.7.
- Exportación OpenAPI y verificación de artefactos generados.

El primer fallo del contrato OpenAPI fue corregido estabilizando los ejemplos de
fecha y sincronizando los artefactos. Desde Prisma 7, «Backend quality» y «API
contract» fallaban en `prisma generate` porque `prisma.config.ts` exige
`DATABASE_URL` y no estaba definida en ese paso (09/12/2026). Ahora «Backend
quality» define una URL ficticia (no hay MySQL en ese job) y «API contract»
escribe el `.env` antes de generar. En local pasan typecheck, lint y build del
backend, y el contrato regenerado no difiere del versionado. Confirmado en
GitHub: el run 48316660708 (commit `a9c5cbe`) pasó los cuatro jobs.

- Detalle de empleado (10/12/2026): `typecheck` y `eslint` de los archivos
  tocados sin errores ni advertencias. En el backend, `tsc`, `build` y
  `lint:check` sin errores, y `openapi:export` sin cambios en el contrato.
  Probado como ADMIN en el navegador:
  - Alta y edición de un incidente: el historial se actualiza solo.
  - Alta y edición de días tomados: al editar, el registro pasa de 3 a 11 días
    con 8 disponibles.
  - Un contacto agregado y editado desde Editar aparece en Detalle sin recargar.
  - Documentos y Cuenta corriente cargan.
  Los datos de prueba se borraron. La vista como USER no se probó, porque no
  hay una cuenta de prueba con ese rol.

- Roles en las escrituras (10/12/2026): en el backend, `tsc`, `build` y
  `lint:check` sin errores; `openapi:export` y `openapi:types` regenerados, y
  `typecheck` del frontend sin errores. Un relevamiento de la metadata compilada
  confirma que las escrituras de los 30 controladores exigen ADMIN (salvo
  `POST /persons/family`) y que no quedan overrides sin ruta. Contra la API
  local, con tokens de un ADMIN y de un USER y ids inexistentes (sin crear
  datos): USER recibe 403 en `POST`, `PUT`, `DELETE`, restore y force, y en
  `DELETE /server-files/:id`; `GET` sigue en 200 y la subida pasa el guard
  (400 sin archivo). ADMIN llega al servicio (404) en esas rutas y en las cinco
  que antes no estaban registradas.

## Pendientes actuales

### Prioridad alta

1. Rotar secretos de desarrollo que hayan sido compartidos y mantener secretos reales
   fuera de archivos versionados o capturas.
2. Actualizar el remoto del frontend de `sae-fronted` a `sae-frontend`.
3. Reconstruir `sae-backend` en producción. Así llegan el bloqueo de
   usuarios inactivos y el arreglo del Excel de vida útil de neumáticos.
   Quedan pendientes, del mismo tema:
   - `GET /users/:id` no tiene restricción de rol;
   - restaurar reactiva al usuario aunque se lo hubiera desactivado antes de
     darlo de baja;
   - un ADMIN puede darse de baja a sí mismo.
4. Migrar MySQL a 9.7 LTS (`PLAN-MYSQL-9.7.md`). La fase 1 (repositorio) está
   hecha: imagen `mysql:9.7` sin `mysql_native_password`, backup con el
   `mysqldump` oficial, CI con 9.7 y directorio de datos nuevo
   `sae-data/mysql-data-97`. El ensayo en desarrollo está hecho (10/12/2026):
   la base local corre en MySQL 9.7.4 (Docker, `mysql-server`) con los datos
   de 8.0 importados y verificados. Encontró que, sin TLS, el driver `mariadb`
   no se autentica tras reiniciar MySQL: se agregó `allowPublicKeyRetrieval`
   al adaptador. También se ensayó con el volcado de producción del 10/12/2026:
   importa completo en 9.7 y el esquema coincide con Prisma. La base local
   quedó con esos datos. Producción quedó migrada el 10/12/2026 (volcado y
   restauración; 8.0 no actualiza en sitio a 9.x): corre en 9.7.4 con los
   datos completos. Se comprobaron el reinicio en frío y el backup con la
   imagen nueva; el backup nocturno anterior venía generando archivos vacíos
   sin avisar. Conservar `sae-data/mysql-data`
   (8.0) y el volcado final al menos 30 días.
   La instalación desde cero ya no importa `02-sae_web.sql` (archivado como
   `sae-data/mysql/archive/legacy-dump-2025-09.sql`), que causaba el P3005 de
   `prisma migrate deploy`; falta confirmarlo levantando los contenedores.

5. Producción (16/12/2026):
   - `sae-frontend` figura `unhealthy`. El healthcheck de `docker-compose.yml`
     usa `wget http://localhost:3003`, que en Alpine puede resolver a `::1`.
     El del Dockerfile usa `127.0.0.1`.
   - Durante el build de `sae-mcp` se pararon los contenedores de SAE (se
     levantaron con `docker compose up -d`). Falta saber por qué; revisar
     `dmesg` por falta de memoria.
   - Hay legajos repetidos: 00034, 00035 y 00037 con dos empleados activos
     cada uno, en la copia de desarrollo.
6. Desplegar el backup de archivos en producción (reconstruir `sae-backup`)
   y elegir dónde va la copia fuera del servidor de `sae-data/backup-data/`
   (`PLAN-EQUIPOS-ARCHIVOS.md`, fase 4). En desarrollo, `storage:check`
   encontró el registro 1 sin archivo y tres archivos sin registro (uno es
   un `.sh`).
7. Aplicar en producción la reclasificación de categorías y tipos de equipo
   (17/12/2026): backup, simulación y `--apply` del script por nombre;
   producción tiene tipos que no están en desarrollo (Automotor, Grua, Pala
   Niveladora).
8. `PLAN-TERCEROS.md` (fases 1 a 3, sin commitear):
   - Reiniciar el backend de desarrollo (`npm run start:dev`): el watch del
     puerto 3305 dejó de reiniciarse y sigue con código anterior a la
     migración de rubros, así que la pantalla de Empresas falla hasta
     reiniciarlo.
   - Commitear y, al desplegar en producción, correr las cuatro migraciones
     antes de reiniciar el backend. Revisar ahí qué empresas son propias
     (`isOwn` se marca para los ids 1, 2 y 3) y las empresas habilitadas de
     cada usuario USER.
   - Asignar titulares a los equipos que hoy figuran a nombre de RESCONI RAUL
     RICARDO (equipos 31, 32 y 42) con **Cambiar titular**.
   - Fase 4 (Proveedor/Cliente) opcional, sin empezar.

### Prioridad media

1. Ampliar tests unitarios e integración para tesorería y otros dominios; esta fase
   añade cobertura focalizada para conciliación y recibos, pero no una suite integral.
2. Evaluar activar `strictNullChecks` en backend.
3. Completar schemas de respuesta en OpenAPI; hoy el contrato documenta principalmente
   cuerpos de entrada.
4. Revisar Dockerfiles para no incluir dependencias de desarrollo en runtime y no
   pasar secretos como argumentos de build.
5. Resolver la advertencia de DTO duplicado `CreateTirePositionDto` en Swagger.
6. Revisar la vulnerabilidad crítica reportada por `npm audit` y confirmar su estado
   actual con una nueva auditoría.
7. Incorporar una ayuda accesible desde `/treasury` que explique flujos, saldos y
   permisos de ADMIN/USER; está planificada, aún no implementada.
8. Decidir el rol de las escrituras operativas que no heredan de
   `BaseController` y siguen abiertas a cualquier usuario autenticado:
   montaje y desmontaje (`tires/assignments/mount`, `unmount`), rotaciones,
   eventos, inspecciones, recapados y posiciones de neumáticos,
   `tires/reports/usage`, `reports/generate` y
   `employees/:employeeId/history/incidents`. También `GET /users/:id`, que
   sigue abierto mientras el listado de usuarios es de ADMIN.

### Prioridad baja

1. Reducir advertencias de ESLint del frontend.
2. Unificar y simplificar la documentación duplicada de los subrepositorios.
3. Corregir la configuración ESM de Jest en el backend: las suites unit/e2e
   fallan al cargar antes de ejecutar pruebas.
4. Agregar pruebas automatizadas para plantillas de ejes, el ledger de
   rotaciones y las medidas por eje.
5. Cargar las medidas por eje de los equipos reales. Mientras un eje no tenga
   medida, la asignación muestra todo el stock.
6. Decidir si se elimina la dependencia `next-themes`, actualmente sin uso después
   de retirar el proveedor que generaba un error de React en desarrollo.
7. `InspectionTypeController` (`inspection-types`) no está registrado en ningún
   módulo: sus rutas no existen. Montarlo o eliminarlo.
8. Combustible de los equipos: los 264 equipos tienen `fuelType` `NONE`
   ("Sin combustible" en el detalle); falta cargar el dato real.
9. Catálogo de equipos: deploy a producción con respaldo previo (pasos en
   `PLAN-CATALOGO-EQUIPOS.md`); asignar modelo a los 30 equipos ex "NN" (el
   usuario lo hace en producción); confirmar BMW X1 xDrive25i con la cédula;
   nombre completo de GROSS "Barranda Volcable 9.30" y nombre comercial de
   los modelos con código (06819ACEMSR10 y similares); fase 6 opcional
   (plantilla de ejes por versión).

### Para más adelante (de planes ya cerrados)

Los planes de ejes, medidas, asignaciones, auxilios, stock de neumáticos y
nómina V1 se completaron y se borraron el 09/12/2026. Su texto completo sigue en
el historial de git (por ejemplo, `git show 66dc91a:PLAN-NOMINA-CUENTAS-CORRIENTES.md`,
que incluye el análisis de la planilla histórica y la especificación más allá
de V1). Quedaron afuera de su alcance:

- Neumáticos:
  - Reporte de equipos sin auxilio o con el auxilio vencido por antigüedad.
  - Auxilios en el modelo o la plantilla por defecto (por ejemplo, camioneta
    con auxilio).
  - Varias medidas homologadas por eje (alternativas reales, no alias).
  - Índice de carga y velocidad mínimos por eje.
- Sueldos:
  - Conceptos recurrentes en el perfil (bonos fijos) y planes de descuento en
    cuotas.
  - Lotes bancarios con estados reportado, ejecutado y confirmado.
  - Permisos finos: separar quien prepara de quien aprueba (hoy todo es ADMIN).
  - Importar netos desde archivo distinto del PDF, conciliación automática y
    migrar el historial completo desde 2011.
  - Pregunta abierta V1-a: si el efectivo se redondea (hoy se sugiere el
    importe exacto y se puede editar).
  - Nota legal: desde la Ley 27.802 (marzo de 2026) la remuneración se paga por
    banco; pagar en efectivo la diferencia con el neto del recibo puede tener
    riesgo laboral e impositivo. Consultarlo con el estudio contable; el sistema
    no lo impide.

## Documentación relacionada

- `sae-backend/README.md`: instalación y operación del backend.
- `sae-frontend/README.md`: instalación y operación del frontend.
- `sae-frontend/docs/`: integración API, arquitectura, despliegue y troubleshooting.
- `PLAN-TESORERIA-CAJAS.md`: alcance, reglas y progreso del módulo de tesorería.
- `PLAN-TABLAS.md`: estandarización de las tablas del frontend.
- `PLAN-CATALOGO-EQUIPOS.md` y `PLAN-CATALOGO-EQUIPOS-PROPUESTA.md`: catálogo
  marca → modelo → versión y unificación de modelos.
- `PLAN-EQUIPOS-ARCHIVOS.md`: archivos de equipos y almacenamiento.
- `PLAN-IMPORTACION-EMPRESAS.md`: importación de empresas desde el sistema anterior.
- `PLAN-MCP-SAE.md`: servidor MCP `sae` para agentes de IA (sólo lectura y descargas).
- `PLAN-TERCEROS.md`: empresas propias, empresa activa por usuario y rubros
  como etiquetas (propuesta, sin empezar).
- `AGENTS.md`: guía operativa única para agentes de IA. `CLAUDE.md` la importa
  con `@AGENTS.md`; `sae-frontend/AGENTS.md` sólo guarda el bloque que regenera
  `next dev`.

## Commits recientes

### Repositorio raíz

- `0624746` - detalle de equipo: encabezado, pestañas, historial y montajes
  por equipo (backend y frontend).
- `145fb42` - login: vuelta al `callbackUrl` aunque `NEXTAUTH_URL` tenga otro
  origen.
- `33f6cb0` - login rehecho con formulario accesible y redirección segura.
- `4660cc6` - documentación de la implementación de bajas de empleados.
- `8b0a107` - actualización de los subrepositorios backend y frontend.

### Backend

- `c2e573e` - flujo de baja de empleados.
- `d02174a` - validación de filtros de archivos del servidor.
- `01ea089` - protección de registros históricos contra borrado.

### Frontend

- `9cd7f2f` - interfaz de baja de empleados.
- `7517070` - unificación de vistas de vacaciones y documentos del empleado.
- `36521b1` - alineación de la interfaz con la política de borrado histórico.

### Auxilios

- Backend: `4d32cf5` - posiciones de auxilio (eje `SPARE`) sin km.
- Frontend: `5dc8a37` - auxilios en el configurador, plantillas y asignaciones.

### Pantalla de asignaciones

- Backend: `c72dcaa` - endpoint de resumen de neumáticos de la flota.
- Frontend: `0ebfb0c` - columna de equipos en la asignación de neumáticos.

### Medidas por eje

- Backend: `32970c2` - medidas de neumático por eje y filtro de stock;
  `59ae6cf` - script de consultas de sólo lectura.
- Frontend: `95178b7` - panel de medidas por eje y filtro en el montaje.

### Ejes y neumáticos

- Backend: `653b59f` - plantillas de ejes y saneamiento del ciclo de neumáticos;
  `1a0f76d` - documentación.
- Frontend: `a2d16de` - plantillas de ejes, configurador y diagrama de chasis;
  `649fd43` - documentación.

### Rediseño de tesorería

- Backend: `79105dc` - recibos desde plantilla A4, exportación a Excel, unión
  de recibos, categoría de donaciones y mensajes de error con detalle.
- Frontend: `74f9dc8` - pantalla con diálogos, exportación, selección de
  recibos, avisos visibles y correcciones de egreso y rendición.

### Tesorería

- Backend: `c829ff7` - cajas, operaciones financieras y recibos PDF.
- Frontend: `52d1c64` - espacio de trabajo de gestión de cajas.
