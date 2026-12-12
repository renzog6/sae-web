# Endpoints GET de la API de SAE

Generado desde `sae-backend/openapi.json` por `scripts/build_reference.py`.
Las rutas son relativas a `SAE_API_URL` (que ya incluye `/api`).
`ADMIN` = requiere rol ADMIN; con el usuario de servicio (USER) devuelve 403.

## Health

- `GET /health` — Health check endpoint

## Validators

- `GET /validators/unique` — Generic unique field validator. Filtros: `model`, `field`, `value`, `excludeId`

## axle-templates

- `GET /axle-templates` — List axle templates (with axles and positions). Filtros: `deleted`, `page`, `limit`, `q`, `equipmentTypeId`
- `GET /axle-templates/{id}` — Get an axle template

## brands

- `GET /brands` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /brands/{id}` — Get item by ID

## business-categories

- `GET /business-categories` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /business-categories/{id}` — Get item by ID

## business-subcategories

- `GET /business-subcategories` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /business-subcategories/{id}` — Get item by ID

## companies

- `GET /companies` — List all companies. Filtros: `deleted`, `page`, `limit`, `q`, `businessCategoryId`
- `GET /companies/{id}` — Get item by ID

## contacts

- `GET /contacts` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /contacts/company/{companyId}` — Get contacts by company
- `GET /contacts/person/{personId}` — Get contacts by person
- `GET /contacts/{id}` — Get item by ID

## dashboard

- `GET /dashboard/summary` — Resumen del tablero de inicio

## employee-accounts

- `GET /employee-accounts/balances` — Saldos de las cuentas corrientes de los empleados de una empresa. Filtros: `companyId`, `date`, `includeTerminated` _(ADMIN)_
- `GET /employee-accounts/balances/export` — Exportar los saldos a Excel. Filtros: `companyId`, `date`, `includeTerminated` _(binario: usar --out; ADMIN)_
- `GET /employees/{employeeId}/account` — Cuenta corriente del empleado. Filtros: `from`, `to` _(ADMIN)_
- `GET /employees/{employeeId}/account/export` — Exportar la cuenta corriente a Excel. Filtros: `from`, `to` _(binario: usar --out; ADMIN)_
- `GET /employees/{employeeId}/salaries` — Sueldo acordado vigente e historial _(ADMIN)_

## employee-categories

- `GET /employee-categories` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /employee-categories/{id}` — Get item by ID

## employee-incidents

- `GET /employee-incidents` — Get all incidents with filtering. Filtros: `deleted`, `page`, `limit`, `q`, `employeeId`, `type`, `paidLeave`
- `GET /employee-incidents/by-employee/{employeeId}` — Get incidents by employee ID. Filtros: `deleted`, `page`, `limit`, `q`, `employeeId`, `type`, `paidLeave`
- `GET /employee-incidents/{id}` — Get item by ID

## employee-positions

- `GET /employee-positions` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /employee-positions/{id}` — Get item by ID

## employee-vacations

- `GET /employee-vacations` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /employee-vacations/{id}` — Get item by ID
- `GET /employee-vacations/{id}/pdf` — Generate PDF for vacation request _(binario: usar --out)_

## employees

- `GET /employees` — Get all employees. Filtros: `deleted`, `page`, `limit`, `q`, `status`, `categoryId`, `positionId`
- `GET /employees/{id}` — Get item by ID
- `GET /employees/{id}/history` — Get employee history

## equipment

- `GET /equipments` — Get all equipment with filters. Filtros: `deleted`, `page`, `limit`, `q`, `status`, `typeId`, `modelId`, `categoryId`, `year`
- `GET /equipments/{id}` — Get item by ID

## equipment-axles

- `GET /equipment-axles` — Get all equipment axles with filtering. Filtros: `deleted`, `page`, `limit`, `q`, `equipmentId`
- `GET /equipment-axles/positions/equipment/{equipmentId}` — Get tire positions by equipment
- `GET /equipment-axles/summary/equipment` — Fleet tire summary. Filtros: `includeWithoutAxles`
- `GET /equipment-axles/{id}` — Get item by ID

## equipment-categories

- `GET /equipment-categories` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /equipment-categories/{id}` — Get item by ID

## equipment-maintenance

- `GET /equipment-maintenance` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /equipment-maintenance/{id}` — Get item by ID

## equipment-models

- `GET /equipment-models` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /equipment-models/by-type/{typeId}` — Get equipment models by type
- `GET /equipment-models/{id}` — Get item by ID

## equipment-transactions

- `GET /equipment-transactions` — Get all equipment transactions with filtering. Filtros: `deleted`, `page`, `limit`, `q`, `type`
- `GET /equipment-transactions/by-equipment/{equipmentId}` — Get equipment transactions by equipment
- `GET /equipment-transactions/{id}` — Get item by ID

## equipment-types

- `GET /equipment-types` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /equipment-types/by-category/{categoryId}` — Get equipment types by category
- `GET /equipment-types/{id}` — Get item by ID

## family

- `GET /persons/family` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /persons/family/{id}` — Get item by ID

## inspections

- `GET /inspections` — Get all inspections. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /inspections/{id}` — Get item by ID

## locations/addresses

- `GET /locations/addresses` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /locations/addresses/city/{cityId}` — Get addresses by city
- `GET /locations/addresses/company/{companyId}` — Get addresses by company
- `GET /locations/addresses/person/{personId}` — Get addresses by person
- `GET /locations/addresses/{id}` — Get item by ID

## locations/cities

- `GET /locations/cities` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /locations/cities/postal-code/{postalCode}` — Get city by postal code
- `GET /locations/cities/province/{provinceId}` — Get cities by province
- `GET /locations/cities/{id}` — Get item by ID

## locations/countries

- `GET /locations/countries` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /locations/countries/{id}` — Get item by ID
- `GET /locations/countries/{id}/provinces` — Get provinces by country

## locations/provinces

- `GET /locations/provinces` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /locations/provinces/code/{code}` — Get province by code
- `GET /locations/provinces/country/{countryId}` — Get provinces by country
- `GET /locations/provinces/{id}` — Get item by ID

## payroll

- `GET /payroll/runs` — Liquidaciones, de la más reciente a la más vieja. Filtros: `companyId`, `periodYear` _(ADMIN)_
- `GET /payroll/runs/{id}` — Liquidación con sus filas, efectivo sugerido y totales _(ADMIN)_
- `GET /payroll/runs/{id}/alimony-report` — Excel de las retenciones alimentarias del mes _(binario: usar --out; ADMIN)_
- `GET /payroll/runs/{id}/deposits-report` — Reporte de depósitos en PDF o Excel. Filtros: `format` _(binario: usar --out; ADMIN)_

## persons

- `GET /persons` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /persons/{id}` — Get item by ID

## server-files

- `GET /server-files` — Get all server files. Filtros: `companyId`, `employeeId`
- `GET /server-files/audit` — List document audit events
- `GET /server-files/{id}/download` — Download a file _(binario: usar --out)_

## tire-assignments

- `GET /tires/assignments/open` — Get open assignments. Filtros: `equipmentId`
- `GET /tires/assignments/tire/{tireId}` — Get assignments history for a tire

## tire-events

- `GET /tires/events`. Filtros: `deleted`, `page`, `limit`, `q`, `tireId`, `eventType`, `fromDate`, `toDate`, `equipmentId`
- `GET /tires/events/{id}`

## tire-inspections

- `GET /tires/inspections`. Filtros: `page`, `limit`, `q`, `tireId`, `equipmentId`, `fromDate`, `toDate`, `minPressure`, `minTreadDepth`
- `GET /tires/inspections/{id}`

## tire-models

- `GET /tires/models` — Get all tire models with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /tires/models/{id}` — Get item by ID

## tire-positions

- `GET /tires/positions`. Filtros: `axleId`
- `GET /tires/positions/{id}`

## tire-recaps

- `GET /tires/recaps` — Get all tire recap records
- `GET /tires/recaps/tire/{tireId}` — Get recap history for a specific tire

## tire-reports

- `GET /tires/reports/average-life` — Promedio de vida útil (km). Filtros: `brand`, `fromDate`, `toDate`, `minKm`
- `GET /tires/reports/brand-ranking` — Ranking de marcas por duración promedio
- `GET /tires/reports/cost-per-km` — Costo total por km recorrido. Filtros: `brand`, `fromDate`, `toDate`, `minKm`
- `GET /tires/reports/export/average-life` — Exportar vida útil promedio (Excel). Filtros: `brand`, `fromDate`, `toDate`, `minKm` _(binario: usar --out)_
- `GET /tires/reports/export/brand-ranking` — Exportar ranking de marcas (Excel) _(binario: usar --out)_
- `GET /tires/reports/export/cost-per-km` — Exportar costo por KM (Excel). Filtros: `brand`, `fromDate`, `toDate`, `minKm` _(binario: usar --out)_
- `GET /tires/reports/export/yearly-recaps` — Exportar recapados anuales (Excel). Filtros: `year` _(binario: usar --out)_
- `GET /tires/reports/over-recap` — Neumáticos recapados más de N veces
- `GET /tires/reports/yearly-recaps` — Reporte anual de recapados por marca. Filtros: `year`

## tire-rotations

- `GET /tires/rotations`
- `GET /tires/rotations/{id}`

## tire-sizes

- `GET /tires/sizes` — Get all tire sizes with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /tires/sizes/{id}` — Get item by ID
- `GET /tires/sizes/{sizeId}/aliases` — Get aliases for a specific tire size

## tires

- `GET /tires` — Get all tires with pagination and filters. Filtros: `deleted`, `page`, `limit`, `q`, `status`, `sizeId`
- `GET /tires/stock/summary` — Tire stock vs fleet demand by size
- `GET /tires/{id}` — Get item by ID

## treasury

- `GET /treasury/cash-boxes` — List cash boxes and calculated balances
- `GET /treasury/cash-boxes/{id}/advances` — List paid employee advances with available balances for a cash box
- `GET /treasury/cash-boxes/{id}/movements` — List paginated cash box movements
- `GET /treasury/cash-boxes/{id}/movements/export` — Export cash box movements to Excel. Filtros: `from`, `to` _(binario: usar --out)_
- `GET /treasury/categories` — List active cash expense categories
- `GET /treasury/custodians` — List active user accounts eligible to guard a cash box _(ADMIN)_
- `GET /treasury/movements/{id}/receipt` — Download the immutable cash movement receipt PDF _(binario: usar --out)_
- `GET /treasury/payment-orders` — List payment orders, filtered by purpose, status, employee or payroll run _(ADMIN)_
- `GET /treasury/renditions` — List recent employee expense renditions
- `GET /treasury/renditions/{id}` — Get a rendition with its expense items
- `GET /treasury/transfers` — List recent cash transfers and reversals _(ADMIN)_

## units

- `GET /units` — List all items with pagination. Filtros: `deleted`, `page`, `limit`, `q`
- `GET /units/{id}` — Get item by ID

## users

- `GET /users` — List users. Filtros: `deleted`, `page`, `limit`, `q` _(ADMIN)_
- `GET /users/{id}` — Get item by ID _(ADMIN)_
