---
name: sae-api
description: Consultar en modo sólo lectura el SAE (Sistema de Administración de Empresas) de la empresa a través de su API REST. Usar cuando pregunten por equipos/flota, neumáticos (stock, montajes, rotaciones, recapados, reportes de vida útil y costo por km), ejes, empleados, novedades, vacaciones, empresas, contactos, mantenimiento, inspecciones o cajas de tesorería.
version: 1.0.0
metadata:
  hermes:
    tags: [sae, erp, api, flota, neumaticos, empleados]
    category: business
---

# SAE API (sólo lectura)

SAE es el sistema de gestión de la empresa (NestJS + MySQL). Esta skill permite
**consultar** sus datos por HTTP. No crea, modifica ni borra nada.

## Cómo llamar a la API

Usar siempre el script incluido, nunca `curl` a mano (maneja el login, renueva
el token y recorta respuestas largas):

```bash
python3 <dir-de-esta-skill>/scripts/sae_api.py health      # ¿está viva la API?
python3 <dir-de-esta-skill>/scripts/sae_api.py whoami      # usuario y rol con el que consultás
python3 <dir-de-esta-skill>/scripts/sae_api.py get <ruta> [clave=valor ...] [--max-chars N] [--out archivo]
```

`<dir-de-esta-skill>` es la carpeta donde está este `SKILL.md`
(normalmente `$HERMES_HOME/skills/business/sae-api`; en el contenedor Docker,
`/opt/data/skills/business/sae-api`).

- La ruta es relativa a `/api`: `get /equipments`, no `get /api/equipments`.
- Los filtros van como `clave=valor`: `get /tires status=IN_STOCK limit=0`.
- Exit code `2` = la API respondió con error (400/403/404). Leer el mensaje.
- Exportaciones Excel/PDF: agregar `--out /tmp/archivo.xlsx` y avisar dónde quedó.

Necesita `SAE_API_URL`, `SAE_API_EMAIL` y `SAE_API_PASSWORD` en el entorno. Si
faltan, decirle al usuario que las configure; **nunca** pedir ni mostrar la
contraseña en el chat.

## Reglas

1. **Sólo lectura.** El script sólo hace GET. Si te piden dar de alta, editar,
   montar, rotar, liquidar o mover dinero, explicá que esta skill no lo permite
   y que se hace desde la web de SAE.
2. **Datos personales.** Empleados, familiares, contactos y direcciones son datos
   de personas: responder sólo lo que se pregunta, sin volcar listados enteros
   con DNI/CUIL, teléfonos o domicilios si no hacen falta.
3. **403 = falta permiso.** El usuario de servicio tiene rol USER. Sueldos,
   liquidaciones, cuentas corrientes, órdenes de pago y usuarios son de ADMIN:
   decir que no hay acceso, no intentar rodearlo.
4. **No inventar.** Si un dato no está en la respuesta, decirlo. Citar el ID o
   el código interno cuando ayude a ubicar el registro en la web.

## Formas de respuesta

- Listados: `{ "data": [...], "meta": { "total", "page", "limit", ... } }`.
  Default `limit=100`; `limit=0` trae todo sin paginar (ojo con el tamaño: filtrá
  con `q=` antes). Usar `meta.total` para contar en vez de traer todo.
- Detalle (`/recurso/{id}`): `{ "data": {...} }`.
- Casi todos los listados aceptan `q` (búsqueda de texto), `page`, `limit` y
  `deleted=true` (dados de baja).
- Montos y decimales llegan como texto (`"12345.67"`). Fechas en ISO UTC; el
  negocio está en Argentina (UTC-3).

## Estrategia

1. Buscar el endpoint en `references/endpoints.md` (agrupados por tema, con sus
   filtros). Si dudás de un filtro, probar con `limit=5` y mirar la forma.
2. Para encontrar un registro por nombre: listado con `q=texto`, tomar el `id`,
   y después pedir el detalle o los endpoints hijos.
3. Para resúmenes, preferir los endpoints ya agregados antes que calcular a mano:
   - `/dashboard/summary`: tablero de inicio.
   - `/tires/stock/summary`: stock de neumáticos vs. demanda de la flota por medida.
   - `/equipment-axles/summary/equipment`: resumen de neumáticos por equipo.
   - `/tires/reports/*`: vida útil, costo por km, ranking de marcas, recapados.
   - `/treasury/cash-boxes`: cajas con saldo calculado.
4. Responder en español rioplatense, breve, con tablas cuando haya varias filas.

## Glosario del dominio

- **Equipo**: unidad de la flota (camión, semirremolque, etc.). Tiene tipo,
  modelo, categoría, año y estado.
- **Eje** (`EquipmentAxle`): cada eje del equipo, con `order` y la medida de
  neumático que usa (`tireSizeId`). Un eje `SPARE` guarda los auxilios (`SP1`, `SP2`).
- **Posición** (`TirePositionConfig`): lugar de una rueda en un eje
  (`positionKey`, `positionNumber` 1..N: izq. ext., izq. int., der. int., der. ext.).
- **Asignación** (`TireAssignment`): un neumático montado en una posición.
  `endDate null` = montado ahora. `/tires/assignments/open?equipmentId=` da lo
  montado en un equipo; `/tires/assignments/tire/{id}` el historial de un neumático.
- **Evento** (`/tires/events`): bitácora de cada operación sobre neumáticos.
- **Medida** (`/tires/sizes`), **modelo** (`/tires/models`), **recapado** (`/tires/recaps`).
- **Novedad** (`/employee-incidents`): licencias, ausencias, etc. de empleados.

## Valores de filtros frecuentes

- Equipo `status`: `ACTIVE`, `INACTIVE`, `MAINTENANCE`, `RETIRED`, `SOLD`.
- Neumático `status`: `IN_STOCK`, `IN_USE`, `UNDER_REPAIR`, `RECAP`, `DISCARDED`.
- Empleado `status`: `ACTIVE`, `SUSPENDED`, `TERMINATED`.
- Novedad `type`: `SICK_LEAVE`, `DISCIPLINARY`, `WARNING`, `ACCIDENT`,
  `FAMILY_EMERGENCY`, `UNJUSTIFIED_ABSENCE`, `VACATION_LEAVE`.
- Evento de neumático `eventType`: `ASSIGNMENT`, `UNASSIGNMENT`, `ROTATION`,
  `INSPECTION`, `RECAP`, `DISCARD`, `OTHER`.
- Fechas en filtros (`fromDate`, `toDate`, `from`, `to`): `YYYY-MM-DD`.
