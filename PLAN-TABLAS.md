# Plan de implementación: estandarización de tablas del frontend

**Estado:** completo (fases 0 a 6)
**Última actualización:** 9 de diciembre de 2026

Este plan se actualizará conforme avance la implementación. Se marcarán con `[x]`
únicamente los pasos realizados y verificados.

## Objetivo y alcance

Unificar todas las tablas de `sae-frontend` en un solo componente y un solo hook,
con el mismo aspecto y comportamiento. Ninguna tabla pierde funciones: cada
migración conserva lo que la tabla hace hoy (acciones, filtros, exportación,
navegación al detalle, totales) y, cuando aplica, suma búsqueda, orden y
paginación correctos.

## Situación actual (relevada el 9/12/2026)

Hoy conviven cuatro formas de armar una tabla:

| Variante | Páginas | Cómo funciona |
| --- | --- | --- |
| `data-table.tsx` (V1) + `useDataTable` + `PaginationBar` | 18: catálogos de empresas, empleados, equipos, neumáticos, configuración, transacciones, usuarios | Paginación en el servidor con `PaginationBar`, pero búsqueda y orden en el cliente sobre la página actual. |
| `data-table-v2.tsx` + `useServerDataTable` | 5: empresas, empleados, vacaciones, equipos, neumáticos | Paginación y filtros por columna en el servidor; el orden sólo reordena la página actual. |
| `components/ui/table` a mano | 3: historial, vacaciones y cuenta del empleado; auditoría de documentos | Cada página resuelve su propio estado. |
| `<table>` HTML propio | Sueldos, saldos, tesorería (pagos, rendiciones, transferencias, cajas), stock de neumáticos, diálogos de sueldos | Estilos y estados propios; `treasury-ui.tsx` tiene su propia tabla. |

### Errores confirmados en el navegador

0. **Catálogos con sólo 10 registros.** Varias páginas pedían la lista sin
   `limit` y el backend devuelve 10 por defecto: Tipos de equipo mostraba 10 de
   48, Ciudades 10 de 110 y Unidades 10 de 13. Lo mismo en selectores: el
   formulario de modelos ofrecía 10 de 68 marcas.
1. **V1 muestra como máximo 10 filas.** `useDataTable` agrega su propia
   paginación de cliente (10 filas) encima de la del servidor. En Marcas, con 50
   por página (página 1 de 2), se ven 10 filas. Afecta a las 18 páginas V1. La
   búsqueda, además, sólo filtra la página cargada.
2. **El filtro de estado de Equipos no recarga la lista.** Con "Todos los
   estados" sigue mostrando 177 equipos activos; la base tiene 264 (177 `ACTIVE`
   y 87 `RETIRED`). `useServerDataTable` arma la `queryKey` sin los filtros
   externos (estado, categoría), así que la consulta no cambia.

### Otros problemas vistos en el código

- En V2, varios filtros de columna se mapean al mismo `q` y se pisan (nombre,
  patente, tipo, modelo); otros (chasis, motor) no se envían.
- El orden de V2 sólo afecta la página visible: es engañoso. El backend
  (`BaseQueryDto`) no acepta `sortBy`/`sortOrder`.
- El menú "Columnas" de V2 muestra el `id` técnico de la columna, aparece sólo
  con hover y no recuerda la elección.
- El campo "Página" de V2 acepta valores fuera de rango.
- Estados distintos por página: "Cargando..." en texto, skeleton, nada.
- `data-table-v2` tiene una regla de negocio de ejemplo pegada
  (`status === 'Confirmed'`) y estilos globales inyectados con `style jsx`.
- El estado (página, búsqueda, filtros) no vive en la URL: volver atrás desde el
  detalle pierde la posición.
- `tires/sizes` recarga la página entera (`window.location.reload()`) después de
  editar alias.

## Decisiones propuestas

- **Un solo `DataTable` compuesto**, siguiendo el patrón de tabla de shadcn/ui
  sobre TanStack Table (ya instalados, sin dependencias nuevas):
  `DataTable`, `DataTableToolbar` (búsqueda, filtros, columnas, ranura para
  acciones como `ReportExportMenu`), `DataTableColumnHeader` (orden),
  `DataTablePagination`, `DataTableRowActions` y estados de carga, vacío y error.
- **Un solo hook `useDataTable` con dos modos:**
  - `client`: para catálogos chicos (marcas, unidades, medidas, categorías,
    tipos, modelos, ubicaciones, puestos, usuarios). Carga todo con `limit: 0` y
    busca, ordena y pagina en el navegador sobre el total.
  - `server`: para listas grandes (equipos, empleados, empresas, neumáticos,
    transacciones, vacaciones). Paginación, filtros y orden en el servidor; la
    `queryKey` incluye todos los parámetros; `placeholderData` mantiene la
    página anterior mientras carga; búsqueda con debounce de 300 ms.
- **Estado en la URL** (`?page=&limit=&q=&sort=&status=`) con un hook propio
  sobre `useSearchParams`, para que volver atrás o compartir un enlace conserve
  la vista.
- **Metadatos por columna** (`meta`): etiqueta legible, alineación (números a la
  derecha con `tabular-nums`), tipo de filtro (texto, selección, rango de
  fechas) y formato (moneda, fecha, km). Formateadores compartidos.
- **Aspecto único:** encabezado fijo, densidad compacta, columna de acciones a
  la derecha con menú de tres puntos, clic en la fila para ir al detalle cuando
  exista, scroll horizontal en pantallas chicas y visibilidad de columnas
  guardada en `localStorage`.
- **Tablas especiales** (sueldos, tesorería, cuenta del empleado, stock de
  neumáticos): conservan su diseño propio (totales, agrupaciones, edición), pero
  usan los mismos primitivos visuales y formateadores. Sólo se migran al
  `DataTable` completo las que son listados.

## Fases

### Fase 0: corregir los errores confirmados

- [x] Catálogos V1 cargan todo (`useGetAllNoLimit` o `limit: 0`): categorías
      y puestos de empleados, categorías y tipos de equipo, ciudades, unidades,
      modelos, inspecciones, recapados y rotaciones de neumáticos, usuarios.
- [x] Marcas, medidas de neumáticos y modelos de equipo: dejan la paginación de
      servidor (que se cortaba en 10 filas) y pasan a catálogo completo con
      paginación y búsqueda en el navegador.
- [x] Modelos de equipo: el filtro por tipo estaba vacío (leía mal la
      respuesta) y el de marca sólo listaba 10; ahora filtran sobre los 166.
- [x] `useServerDataTable`: Equipos incluye estado y categoría en la
      `queryKey`; el hook vuelve a la página 1 cuando cambian los filtros.
- [x] Selectores de formularios con catálogo completo: marcas y tipos en
      modelos de equipo; categorías y puestos en alta, edición y listado de
      empleados.
- [x] Verificado en el navegador: Tipos 48, Ciudades 110, Unidades 13, Medidas
      17, Modelos 166 (50 por página, filtro por tipo = 9 como en la base),
      Equipos con "Todos los estados" = 264 y vuelta a la página 1, selectores
      con 68 marcas y 48 tipos.

### Fase 1: componentes y hook base

- [x] `components/data-table/`: `DataTable` y sus piezas, estados de carga,
      vacío y error.
- [x] `useDataTable` con modos `client` y `server`, y estado en la URL.
- [x] Formateadores compartidos (moneda, fecha, número) y `meta` de columnas.
- [x] Documentar el uso en `sae-frontend/README.md`.

**Notas de implementación (fase 1)**

- Punto de entrada: `@/components/data-table` (`index.ts`). El componente
  nuevo está en `data-table-view.tsx` porque `data-table.tsx` sigue siendo V1
  hasta la fase 6.
- `useTableState` (memoria) y `useUrlTableState` (URL) devuelven la misma
  forma. Cambiar búsqueda, filtros, orden o tamaño de página vuelve a la
  página 1; refrescar datos tras editar no (`autoResetPageIndex: false`).
- URL: `page`, `limit`, `q`, `sort=campo.asc` y `f.<columna>`; las listas se
  guardan como `[]a|b`. `useUrlTableState` necesita un `<Suspense>` arriba.
- La búsqueda ignora mayúsculas y tildes. Un `header` de texto se vuelve
  encabezado ordenable sin código extra.
- La visibilidad de columnas se guarda en `localStorage` (`sae.table.<clave>`)
  recién después de leerla: en desarrollo React monta los efectos dos veces y
  el valor inicial pisaba el guardado.
- Probado con una página temporal (ya borrada) sobre ciudades: búsqueda con
  tildes, orden, filtro por provincia con conteos, tamaño de página, URL al
  recargar, selección, clic en fila, menú de acciones y columnas recordadas.
  Ninguna página real usa todavía estas piezas; eso empieza en la fase 2.

### Fase 2: migrar catálogos (modo `client`)

- [x] Configuración: marcas, unidades, ubicaciones.
- [x] Empresas: rubros y subrubros.
- [x] Empleados: categorías y puestos.
- [x] Equipos: categorías, tipos y modelos.
- [x] Neumáticos: modelos, medidas (sin `window.location.reload()`),
      inspecciones, recapados y rotaciones.
- [x] Usuarios.

**Notas de implementación (fase 2)**

- Las 16 páginas usan `useDataTable` + `DataTable` + `DataTableToolbar`, con
  orden inicial por nombre (por fecha descendente en los historiales de
  neumáticos) y columnas recordadas por página (`storageKey`).
- Acciones en el menú de tres puntos (`getActionsColumn`): Editar, Eliminar,
  Restaurar y "Agregar medida alternativa". Se mantienen todos los diálogos y
  avisos.
- Los desplegables de estado (unidades, rubros, subrubros) pasaron a la columna
  "Estado" con filtro facetado (`getActiveStatusColumn`). Marca y tipo de
  modelos de equipo, provincia, categoría, rol, marca y medida de neumáticos
  también son filtros facetados.
- Las columnas de relaciones usan `id` + `accessorFn` de texto, así ordenan y
  entran en la búsqueda. Los decimales de Prisma (`rimDiameter`, presión,
  profundidad, costo) pasan por `toNumber`/`formatNumber`; antes la llanta
  22,5" se veía como 22".
- La búsqueda de medidas incluye los alias. Cerrar el diálogo de alias
  invalida la consulta en lugar de recargar la página.
- El estado de carga es `isPending` (no `isLoading`): con la ventana en
  segundo plano React Query pausa el reintento y la tabla mostraba "Todavía no
  hay…" en vez del esqueleto. Todas las páginas pasan `onRetry`.
- Verificado en el navegador: las 16 páginas con sus totales, orden, filtros
  facetados (tipo "Acoplado Cerealero" = 9), búsqueda por alias, 22,5", menú
  de acciones con su diálogo, y error de red → "Reintentar" → recupera.
- `app/equipments/transactions` todavía usa la tabla V1: es de la fase 4.

### Fase 3: backend para listas grandes

- [x] `sortBy` y `sortOrder` en `BaseQueryDto`, con lista blanca de campos por
      módulo.
- [x] Filtros específicos en lugar de reutilizar `q` donde hoy se pisan.
- [x] `npm run openapi:export` y `npm run openapi:types`.

**Notas de implementación (fase 3)**

- `BaseService.getSortableFields()` es la lista blanca: nombre público →
  `orderBy` de Prisma (`sortField("model.brand.name")`). Un campo fuera de la
  lista devuelve 400 con los permitidos; las listas sin lista blanca rechazan
  cualquier `sortBy`. El orden agrega `id` de desempate para que las páginas
  sean estables.
- Listas con orden: equipos, empleados, empresas, neumáticos y transacciones de
  equipos. Vacaciones usa el endpoint de empleados.
- Filtros por columna (contiene, combinados con AND y sin pisar `q`):
  - Equipos: `name`, `internalCode`, `licensePlate`, `chassis`, `engine`,
    `typeName`, `modelName`, `brandName`.
  - Empleados: `employeeCode`, `fullName` (cada palabra en nombre o apellido),
    `cuil`.
  - Empresas: `name`, `businessName`, `cuit`.
  - Neumáticos: `serialNumber`, `brandName`, `modelName`.
- Corregido `positionId` en empleados: filtraba por una relación inexistente y
  devolvía 500.
- Verificado contra la API local: orden por patente y por relación, 400 para
  campo o dirección inválidos, filtros combinados (tipo "cereal" + marca "ombu"
  = 4), nombre en dos palabras y `positionId` con los conteos de la base.

### Fase 4: migrar listas grandes (modo `server`)

- [x] Equipos, empleados, empresas, neumáticos, vacaciones.
- [x] Transacciones de equipos.
- [x] Mantener `ReportExportMenu` con los filtros activos.

**Notas de implementación (fase 4)**

- Las seis listas usan `useUrlTableState` + `useQuery` con
  `placeholderData: keepPreviousData` + `useDataTable({ mode: "server" })`.
  `toServerQuery` traduce el estado a `page`, `limit`, `q`, `sortBy`,
  `sortOrder` y un parámetro por filtro; cada página declara su mapa
  columna → parámetro (`type` → `typeName`, `fullName` → `lastName` para
  ordenar, etc.).
- Página, búsqueda, filtros y orden viven en la URL: volver atrás desde el
  detalle conserva la vista. Quitar un filtro por defecto escribe `f=0` para
  que "todos los estados" sobreviva a una recarga.
- Los filtros de texto por columna (que V2 tenía debajo del encabezado)
  siguen ahí con `headerTextFilter()`; la barra queda con la búsqueda general y
  los filtros de selección. Los desplegables de estado, categoría, rubro y
  tipo pasaron a filtros de selección única (`multiple: false`) en su columna:
  el backend acepta un valor.
- Columnas nuevas: código interno, categoría y estado en equipos; estado en
  empleados (con puesto como filtro). Las columnas que el backend no ordena
  (descripción, antigüedad, días de vacaciones, posición, moneda) tienen
  `enableSorting: false`.
- Exportación: equipos envía estado y categoría; empleados y neumáticos, el
  estado; vacaciones, sólo activos, como antes.
- Transacciones: el botón "Editar" abría un diálogo que la página nunca
  dibujaba (no hacía nada); se quitó. La búsqueda ahora consulta al servidor
  (observación) en lugar de filtrar sólo la página visible.
- Verificado en el navegador contra la base: equipos 177 activos / 264 todos,
  John Deere 44 activos y 66 en total, orden por tipo descendente en página 2,
  volver atrás desde el detalle a la página 3; empleados 61 activos, puesto
  "Otros" 50, "jose aguirre" 1; vacaciones 61; empresas 3 (razón social "rcm"
  = 1); neumáticos 32 (Aplus en stock 16, en uso 0); transacciones 0.

### Fase 5: tablas especiales

- [x] Empleado: historial, vacaciones y cuenta.
- [x] Auditoría de documentos.
- [x] Sueldos y saldos.
- [x] Tesorería: pagos, rendiciones, transferencias y cajas.
- [x] Stock de neumáticos.

**Notas de implementación (fase 5)**

- Listados → `DataTable` completo (modo `client`, con búsqueda, orden,
  paginación y columnas recordadas): órdenes de pago (filtros de tipo y
  estado), rendiciones (clic en la fila abre el detalle), transferencias,
  liquidaciones anteriores, saldos de cuentas corrientes (filtro de estado,
  100 filas por página como antes), historial y vacaciones del empleado
  (acciones en el menú de tres puntos) y auditoría de documentos.
- Tablas de cálculo o edición → `SimpleTable` / `SimpleCell`
  (`components/data-table/simple-table.tsx`): mismo aspecto que `DataTable`
  (borde, encabezado fijo, alineación por columna) sin orden ni paginación.
  Líneas de la liquidación (totales en `footer`), cuenta corriente (saldo al
  inicio, saldo acumulado y totales), historial de sueldo, ítems de rendición,
  movimientos de caja (selección y descarga de recibos), importación de saldos
  iniciales y de recibos, órdenes de efectivo y stock de neumáticos (incluido
  el detalle desplegable).
- Los encabezados de importes ahora se alinean a la derecha como sus celdas.
- Los selectores sueltos de tipo y estado de pagos y el buscador propio de
  saldos pasaron a la barra de la tabla.
- Verificado en el navegador: vacaciones del empleado 6 (29), historial del
  empleado 12 (7), auditoría (1), saldos (61), stock (32). Tesorería y
  liquidaciones estaban vacías: se crearon dos cajas, una transferencia, dos
  órdenes (una pagada), una rendición con un gasto y un borrador de
  liquidación de 61 empleados; se revisaron filas, filtros, acciones por
  estado, detalle y totales, y después se borró todo (tablas de tesorería y
  liquidaciones otra vez en 0). La cuenta corriente sólo se vio vacía: no hay
  movimientos en la base.

### Fase 6: limpieza

- [x] Borrar `data-table-v2.tsx`, `pagination-bar.tsx` y `useServerDataTable`.
- [x] Borrar la tabla de `treasury-ui.tsx` (hecho con la fase 5).
- [x] Actualizar `README.md` y `ESTADO-ACTUAL.md`.

**Notas de implementación (fase 6)**

- Borrados, sin usos: `data-table.tsx` (V1), `data-table-v2.tsx`,
  `pagination-bar.tsx`, `components/hooks/` (`useDataTable` V1 y
  `useServerDataTable`), `EntityErrorState` y `EntityLoadingState` (los
  estados de carga y error ahora los dibuja `DataTable`).
- `data-table-view.tsx` pasó a llamarse `data-table.tsx`; se sigue importando
  desde `@/components/data-table`.

## Verificación por fase

- `npm run typecheck` y `npx eslint <archivos tocados>` en el frontend; en la
  fase 3, además `npx tsc --noEmit`, `npm run build` y `npm run lint:check` en el
  backend.
- Probar cada tabla migrada en el navegador integrado: búsqueda, orden, filtros,
  paginación, acciones, exportación y volver atrás desde el detalle.
