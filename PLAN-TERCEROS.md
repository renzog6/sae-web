# Empresas propias, empresa activa y rubros

**Estado:** fases 1, 2 y 3 hechas (16/12/2026, sin commitear). La fase 4 es opcional y no se empezó.
**Objetivo:** ordenar el módulo de Empresas para un grupo de tres empresas
propias que operan juntas y comparten terceros: distinguir las propias de los
terceros, llevar el historial de titulares de los equipos, permitir trabajar
con una empresa activa y clasificar a los terceros con varios rubros.

Las preguntas marcadas con **❓** necesitan tu respuesta; si no respondés, se
aplica lo propuesto.

## 1. Situación actual

- `Company` guarda a la vez las **empresas propias** y los **terceros**. Hoy son
  1770 registros y nada distingue a las propias:

  | id | Empresa | CUIT | Rol real |
  |---|---|---|---|
  | 1 | RCM S.A | 30-71070350-3 | Empresa principal |
  | 2 | MANSILLA EDDA MONICA | 23-14103902-4 | Empresa propia (persona física): tiene empleados y una camioneta |
  | 3 | RESCONI MILTON CESAR | 20-38151590-8 | Empresa propia (persona física): tiene equipos y campos |

- **Rubro**: un solo `BusinessCategory` por empresa (`Company.businessCategoryId`).
  Hay 41 rubros; 1460 empresas (82 %) no tienen ninguno y solo 5 rubros están en
  uso (Transportista 163, Corredor 100, Arrendador 45, Agricultura 1,
  Concesionario 1). Las empresas 2 y 3 tienen "Arrendador" por un dato viejo que
  no corresponde.
- En los rubros se mezclan **relaciones** (Proveedor, Productor, Empleado,
  Banco, Comuna) con **actividades** (Combustibles, Neumáticos, Taller...).
  Un tercero que hace varias cosas (Gonar: concesionario, repuestos y taller;
  Ciotti Dante: transportista y arrendador) no se puede clasificar bien.
- **Subcategorías** (`BusinessSubCategory`): tienen ABM y pantalla, pero
  `Company` no las referencia. Hay 20 de ejemplo y ninguna se usa.
- **Empresa del usuario**: `User.companyId` (por defecto 1). Casi ningún listado
  filtra por empresa. Las excepciones son Tesorería (un USER ve solo las cajas
  de su empresa; un ADMIN, todas) y los archivos del servidor (control de acceso
  por empresa). Las liquidaciones reciben la empresa de forma explícita.
- **Equipos**: 262 son de RCM y 3 están a nombre de la empresa 867
  (RESCONI RAUL RICARDO): el 31 (AE535EW, dado de baja), el 32 (AE535EX,
  vendido el 30/09/2025) y el 42 (AC785EN, vendido). Raúl era el dueño
  original; por la sucesión, sus equipos pasaron a RCM.
- La **observación** de algunos equipos ("Monica", "Rulo") indica el chofer,
  no el titular. La asignación de choferes queda para más adelante (sección 7).
- **Titular de un equipo**: `Equipment.companyId` guarda solo el titular
  actual. No hay historial de titulares. Las compras y ventas
  (`EquipmentTransaction`, una de cada una por equipo) registran operaciones
  con terceros, no traspasos (entre empresas del grupo o por sucesión).

## 2. Decisiones tomadas

| Tema | Decisión | Por qué |
|---|---|---|
| Cuentas corrientes de clientes y proveedores | Fuera de alcance | Pedido del usuario |
| Contratos (arrendamientos) | Fuera de alcance | Pedido del usuario |
| Empresas propias | Una marca `isOwn` en `Company`, no una tabla aparte | Una empresa propia puede ser también tercero de otra del grupo sin duplicar el CUIT, y las relaciones actuales (empleados, equipos, órdenes de pago, historial...) no cambian |
| Varias empresas por usuario | Tabla `UserCompany` (empresas habilitadas) | Mónica y Milton tienen empleados y equipos propios que se administran desde el mismo sistema |
| Empresa activa | Selector en la barra superior: una empresa habilitada o "Todas" | Lo habitual en sistemas multiempresa |
| Alcance de la empresa activa | Es un **filtro y un valor por defecto**, no un límite de seguridad. La seguridad la da `UserCompany` | Las tres empresas operan juntas; tiene que poder verse todo junto |
| Datos compartidos | Terceros, catálogos, rubros, neumáticos y repuestos son comunes a las tres empresas | Un proveedor le vende a todo el grupo; no se carga tres veces |
| Neumáticos | Sin empresa propia: siguen al equipo donde están montados | Evita doble fuente de verdad |
| Rubros | Etiquetas múltiples (N:M) y nombre único "Rubro" en la interfaz | Un tercero puede tener varias actividades |
| Subcategorías | Se eliminan (tabla, API, pantallas y servicios) | No se usan ni se pueden asignar |
| Mónica empleada de RCM | Sin cambios de modelo: `Employee` de RCM y `Company` 2 son registros distintos | Empleado y empresa son entidades diferentes |
| Titular de un equipo | En el modelo puede ser cualquier empresa (❓2), pero por ahora la operación "Cambiar titular" solo acepta empresas propias (❓7). Los titulares que ya son terceros (empresa 867) se conservan | Respuesta del usuario |
| Historial de titulares | Registro de períodos `EquipmentOwnership`, igual que `TireAssignment`: `endDate null` es el titular actual. `Equipment.companyId` sigue siendo el titular actual y se actualiza en la misma transacción | Un cambio de titular (sucesión, traspaso entre empresas del grupo) no se pierde al cambiar el campo, y se puede saber de quién era un equipo en una fecha |
| Equipos de Raúl Resconi | La migración solo crea el período inicial con el titular actual. El usuario registra después, desde la ficha, a quién pertenece cada equipo | Respuesta del usuario (❓1 y ❓6) |

## 3. Preguntas abiertas

- ✅1. **Equipos de la empresa 867.** Raúl Resconi era el dueño original
  (padre de Milton); por la sucesión, todos sus equipos pasaron a RCM. Se
  registra como cambio de titular por sucesión (fase 1b).
- ✅2. **Equipos a nombre de terceros.** El modelo lo admite.
- ✅6. **Fecha de la sucesión.** No hace falta: el usuario carga él mismo el
  titular de cada equipo con "Cambiar titular".
- ✅7. **Equipos de terceros.** Fuera de alcance por ahora: "Cambiar titular"
  solo acepta empresas propias. Los equipos que hoy son de un tercero aparecen
  solo con "Todas" hasta que se les asigne una empresa propia.
- ✅8. **Compra y venta con titular.** Fuera de alcance por ahora: compras y
  ventas no cambian el titular.
- **❓3. Empresas habilitadas de un ADMIN.** Propuesto: un ADMIN tiene todas las
  empresas propias sin necesidad de cargarlas; un USER, solo las de
  `UserCompany`.
- **❓4. Usuarios de servicio del MCP.** Propuesto: se los trata como USER; ven
  "Todas" sus empresas habilitadas, y las herramientas aceptan un filtro
  opcional por empresa.
- **❓5. Rubros de relación (Proveedor, Productor, Empleado, Banco, Comuna).**
  Propuesto: mantenerlos como rubros por ahora. Si hace falta distinguir
  proveedor y cliente, se hace en la fase 4.

## 4. Fases

### Fase 1 — Empresas propias y titulares de equipos

**1a. Marca de empresa propia**

- [x] Esquema: `Company.isOwn Boolean @default(false)` + índice. Migración que
      marca las empresas 1, 2 y 3.
- [x] Backend: filtro `isOwn` en `GET /companies` y en el DTO de consulta;
      `isOwn` solo lo cambia un ADMIN.
- [x] Backend: validar que sean empresas propias la empresa de empleados,
      cajas, liquidaciones, órdenes de pago (`companyId`, no el beneficiario)
      y usuarios. El titular de un equipo puede ser cualquier empresa, y
      `EquipmentTransaction.companyId` es la contraparte (proveedor o
      cliente): ninguno de los dos se valida.
- [x] Frontend: listado de empresas con pestañas o filtro "Propias / Terceros";
      insignia en la ficha; los selectores de empresa de empleados, cajas,
      liquidaciones y usuarios muestran solo las propias.
- [x] OpenAPI y tipos del frontend y del MCP; mapper de empresa del MCP con
      `isOwn`.

**1b. Historial de titulares de equipos**

- [x] Esquema: `EquipmentOwnership` (`equipmentId`, `companyId`, `startDate`,
      `endDate` null = titular actual, `reason` = `INITIAL | PURCHASE |
      TRANSFER | INHERITANCE | OTHER`, `observation`, `userId`). Un solo período
      abierto por equipo. Migración: cada equipo recibe un período `INITIAL`
      con su titular actual, desde la fecha de su compra si la tiene.
- [x] Backend: operación "Cambiar titular" (ADMIN): fecha, nueva empresa
      (solo empresas propias, ❓7), motivo y observación. En una transacción cierra el período abierto, abre
      el nuevo y actualiza `Equipment.companyId`. La fecha no puede ser
      anterior al inicio del período abierto. Queda en el historial del equipo.
- [x] Backend: corregir o borrar el último cambio (reabre el período anterior
      y restituye el titular).
- [x] Frontend: en la ficha del equipo, sección **Titulares** con los períodos
      y el botón **Cambiar titular**. El alta de equipo crea el período
      `INITIAL`.
- [x] Datos: ninguna corrección automática. El usuario asigna el titular de
      los equipos 31, 32 y 42 (y de los que haga falta) desde la ficha.
- [x] Guía `alta-de-equipo.md` y nueva sección en la ayuda de equipos.

### Fase 2 — Empresas habilitadas y empresa activa

En dos partes. Primero la base y después un módulo por vez.

**2a. Base**

- [x] Esquema: `UserCompany (userId, companyId)` con clave compuesta.
      Migración: cada usuario recibe su `companyId` actual.
      `User.companyId` queda como empresa por defecto y debe estar entre las
      habilitadas.
- [x] Backend: el frontend envía la empresa activa en el encabezado
      `X-Company-Id`; si no viene, se toman "Todas". Un decorador
      (`@ActiveCompany()`) resuelve una lista de ids: la empresa pedida, si
      está habilitada (si no, 403), o todas las habilitadas.
- [x] Backend: ABM de empresas habilitadas en usuarios (ADMIN).
- [x] Frontend: selector en la barra superior (empresas habilitadas + "Todas");
      la elección se guarda en `User.preferences` y `BaseApiService` envía el
      encabezado. Al cambiar de empresa se invalidan las consultas de
      TanStack Query.
- [x] Frontend: empresas habilitadas en la ficha del usuario.

**2b. Módulos** (cada uno filtra por la empresa activa y la usa como valor por
defecto en las altas; con "Todas" muestra una columna Empresa)

- [x] Empleados (lista, alta, reportes).
- [x] Equipos (lista, alta, reportes) y movimientos de equipos. Se filtra por
      titular actual; los equipos de terceros, según ❓7.
- [x] Tesorería: el control actual por `User.companyId` pasa a usar las
      empresas habilitadas.
- [x] Liquidaciones y cuentas de empleados.
- [x] Archivos del servidor: el control de acceso pasa a usar las empresas
      habilitadas.
- [x] Tablero: indicadores de la empresa activa o consolidados.
- [x] MCP: según ❓4; revisar `sae-mcp/src/api/allowlist.ts`.

### Fase 3 — Rubros como etiquetas

- [x] Esquema: `CompanyBusinessCategory (companyId, businessCategoryId)`.
      Migración con traspaso de los 310 rubros asignados. Después se quitan
      `Company.businessCategoryId` y `BusinessSubCategory`.
- [x] Datos: quitar "Arrendador" a las empresas 2 y 3; corregir "Ecomiendas";
      ampliar el nombre a `VarChar(60)`.
- [x] Backend: alta y edición de empresa con `businessCategoryIds: number[]`;
      el filtro del listado busca empresas que tengan cualquiera de los rubros
      elegidos; no se puede borrar un rubro en uso.
- [x] Backend: eliminar el módulo `business-subcategories`.
- [x] Frontend: "Rubro" en toda la interfaz; selección múltiple en la ficha y el
      formulario; los rubros se muestran como insignias en el listado; se
      quitan la pantalla y la tarjeta de subcategorías.
- [x] Reportes de empresas, si muestran el rubro.
- [x] MCP: mapper de empresa con la lista de rubros; quitar subcategorías de la
      lista permitida.

### Fase 4 — Proveedor y cliente (opcional)

- [ ] `Company.isSupplier` e `isCustomer`, con filtros en el listado. El
      beneficiario de una orden de pago se elige entre los proveedores.
- [ ] Pasar a estas marcas los rubros de relación (❓5) y borrarlos.

## 5. Impacto en documentación

- `README.md` de la raíz y de cada aplicación: empresa activa y rubros.
- Guías de ayuda: `alta-de-empleado.md`, `alta-de-equipo.md`,
  `ficha-del-empleado.md` y `primeros-pasos.md` (selector de empresa).
- `AGENTS.md`: regla de que la empresa activa es un filtro y cómo se lee en el
  backend (`@ActiveCompany()`).

## 6. Notas de implementación

**Fase 1 (16/12/2026).** Migraciones `20261216100000_company_is_own` y
`20261216100100_equipment_ownership` (265 períodos `INITIAL` con `startDate`
de la compra o null).
- `assertOwnCompany` (`sae-backend/src/common/utils/own-company.ts`) valida la
  empresa propia en altas de empleados, cajas, órdenes de pago (`companyId`),
  liquidaciones y usuarios; en edición, sólo si cambia la empresa.
- Quitar `isOwn` a una empresa con empleados, cajas, liquidaciones, usuarios o
  equipos da 400 (los conteos incluyen registros dados de baja: es el lado
  seguro).
- Titulares: `GET`, `POST /equipments/:id/ownerships` y
  `DELETE /equipments/:id/ownerships/last`. Cambiar y deshacer bloquean la fila
  del equipo (`SELECT … FOR UPDATE`). La fecha es `AAAA-MM-DD`, existente, no
  futura y no anterior al inicio del período abierto. El `PUT` del equipo
  nunca escribe `companyId`, salvo la asignación inicial de un equipo sin
  titular. Alta y asignación inicial crean el `INITIAL` con `startDate` null.
- El módulo de equipos no usa `HistoryLog`; el historial queda en
  `equipment_ownerships`.
- Probado contra la API y en el navegador; datos de prueba borrados.

**Fase 2a (16/12/2026).** Migración `20261216110000_user_companies` (una fila
por usuario con su empresa por defecto).
- `CompanyScopeService` (`src/common/company-scope/`, módulo global) y
  `@CompanyScopeInput()`. Header `X-Company-Id`: ausente o `all` = todas las
  habilitadas; no habilitada → 403; no numérico → 400.
- `GET /users/me/companies`, `PUT /users/me/active-company` (se guarda en
  `preferences.activeCompanyId`), `GET`/`PUT /users/:id/companies` (ADMIN).
- Frontend: `company-switcher.tsx` en el encabezado; `ApiClient` envía el
  header; la elección se recuerda en `localStorage` (`sae.activeCompany`, por
  usuario) y en el servidor. Ficha de usuario con **Empresas habilitadas** y
  selector de empresa por defecto.

**Fase 2b (16/12/2026).**
- `CompanyScopeService.filterWhere(scope, role, field)`: ADMIN con "Todas" no
  filtra (ve equipos de terceros); con empresa activa o para un USER filtra por
  `{ in: companyIds }` (lista vacía = sin resultados). Lo usan empleados,
  equipos (titular actual), compras y ventas (titular del equipo, listado y
  Excel), tablero y reportes (`filter.companyIds` lo fija el servidor).
- Tesorería (interceptor `CompanyScopeInterceptor`) y archivos del servidor
  usan las empresas habilitadas ∩ activa. Liquidaciones filtran por la activa
  si el pedido no trae empresa. No se filtran los `GET /:id`.
- Un responsable de caja puede ser un usuario habilitado para la empresa (no
  sólo el de empresa por defecto).
- Altas de empleado, equipo y caja precargan la empresa activa (o la por
  defecto con "Todas"); el formulario de empleado tiene selector de empresa.
- Ante un 403 "No tenés acceso a esa empresa", el frontend vuelve a "Todas" y
  reintenta una vez.
- MCP: `empresaId` opcional en `sae_buscar_empleados` y `sae_buscar_equipos`.
- `PUT /users/:id` fusiona `preferences` (no borra claves).
- El listado de empleados muestra la columna Empresa con "Todas", y el reporte
  de empleados lee `filter.companyIds`, igual que el de equipos.
- El tablero no filtra neumáticos ni el total de empresas.

**Fase 3 (16/12/2026).** Migración
`20261216120000_company_business_categories`: tabla
`company_business_categories` (308 asignaciones, sin el "Arrendador" de las
empresas 2 y 3), rubro 131 corregido a "Encomiendas", nombre del rubro hasta
60 caracteres; se eliminaron `companies.businessCategoryId` y
`business_subcategories`.
- Las respuestas de empresa traen `businessCategories: [{ id, name }]`; alta y
  edición reciben `businessCategoryIds` (reemplaza el conjunto en una
  transacción; `[]` quita todos; ausente no toca los rubros).
- `GET /companies` filtra por `businessCategoryId` (uno) o
  `businessCategoryIds` (lista), "tiene alguno de".
- Borrar un rubro asignado a empresas da 400.
- Frontend: "Rubros" en toda la interfaz, combobox multiselección
  (`business-category-multi-select.tsx`) en la ficha y en el alta, insignias en
  el listado. En la ficha los rubros se editan sólo en su tarjeta; el
  formulario de datos no los envía.
- Se eliminaron el módulo, las pantallas y la API de subcategorías.
- `seed.ts` crea las asignaciones de rubros y las empresas habilitadas de los
  usuarios sembrados.

## 7. Para más adelante

- **Asignación de choferes a equipos.** Hoy se anota en la observación del
  equipo (por ejemplo, "Monica", "Rulo"). Probablemente sea un registro de
  períodos equipo–empleado, igual que el de titulares. Va en su propio plan.
- Equipos a nombre de terceros (❓7) y qué empresa del grupo los usa.
- Cambio de titular al registrar una compra o una venta (❓8).
