# Importación de empresas desde el sistema anterior

**Estado:** importado en desarrollo (11/12/2026) y en producción (12/12/2026).
**Fuente:** `Provedores.xlsx` (exportación del otro sistema), relevado el
11/12/2026: 1.771 filas, 99 columnas, una hoja.
**Base de desarrollo hoy:** 3 empresas, 110 ciudades, 24 provincias,
41 rubros (`BusinessCategory`).

Las preguntas marcadas con **❓** necesitan tu respuesta; si no respondés, se
aplica lo propuesto.

## 1. Qué trae el Excel

| Columna | Cargadas | Observaciones |
|---|---|---|
| Código | 1.771 | Único. Es el id del otro sistema. |
| Nombre | 1.771 | Único. En 38 filas es un nombre de fantasía ("LO JACK - OLEIROS S.A."). |
| Razón Social | 1.767 | Faltan 4: se usa el Nombre. |
| CUIT | 1.770 | Todos con formato `XX-XXXXXXXX-X` y dígito verificador correcto. Uno con prefijo `00`. Falta en **GRUPO FERNANDEZ** (código 2130). |
| IVA | 1.770 | 4 valores: Responsable Inscripto 1.472, Monotributista 244, Exento 32, Consumidor Final 22. |
| Activo | 1.771 | 5 inactivas (E.ZENI, BALVERDI, FADEL, FANTYNI, GRANAR). |
| Cliente / Proveedor / Transportista / Contratista / Corredor / Arrendatario / Comprador-Vendedor | 1.771 | Flags Sí/No. Proveedor 1.691, Cliente 252, Transportista 164, Contratista 123, Corredor 104. |
| Domicilio | 1.122 | Texto libre ("SARMIENTO 166"). Hay de relleno: "CALLE FALSA 1234" (4). 151 sin localidad. |
| Localidad / CP / Provincia | 1.379 | 248 localidades distintas; **sólo 73 existen** en `cities` (cubren 782 filas). CABA viene con CP `0000` (239). Salta no está en `provinces`. |
| Mail | 310 | 11 con varios mails separados por coma. |
| Teléfono / Celular | 30 | Pocos. |
| Cta_Contable_Gasto | 905 | 54 valores ("MAQ-Repuestos y Reparaciones", "AGR-Labores"...). |
| Observaciones | 17 | Notas sueltas. |

El resto (retenciones, IIBB, cuentas contables, convenio multilateral,
tarjetas, listas de precios, etc.) es contable/fiscal y **no tiene dónde ir** en
el modelo actual. Se descarta salvo que se decida otra cosa.

Ya existen en la base 3 de los CUIT del Excel: RCM S.A, MANSILLA y RESCONI.

## 2. Mapeo propuesto a `Company`

| `Company` | Desde |
|---|---|
| `cuit` | CUIT (clave de cruce) |
| `name` | Nombre |
| `businessName` | Razón Social (o Nombre si falta) |
| `isActive` | Activo |
| `information` | Texto armado: "Importado del sistema anterior. Código: N. IVA: X. Roles: Proveedor, Cliente…" + Observaciones (+ domicilio si no hay localidad) |
| `businessCategoryId` | ❓ ver sección 3 |
| `addresses` | Domicilio + Localidad (ver sección 4) |
| `contacts` | Mails (uno por `Contact` EMAIL) y teléfonos (PHONE) |

## 3. Decisiones

1. **Esquema: no se toca** (decidido 11/12/2026). Código del otro sistema,
   condición de IVA y roles (Proveedor, Cliente, Transportista, etc.) quedan
   como texto en `information`. La clave de cruce para reimportar es el CUIT.
2. **❓ Rubro.** Propuesto: asignar sólo los evidentes desde los flags
   (Transportista → "Transportista", Corredor → "Corredor", Arrendatario →
   "Arrendador") y dejar el resto sin rubro. Mapear las 54 cuentas de gasto a
   rubros requiere una tabla que armarías vos.
3. **Ciudades faltantes.** Propuesto: crear las ~175 ciudades que no existen
   (nombre + CP + provincia del Excel) y agregar la provincia Salta. CABA con
   CP `0000` va a "Ciudad Autonoma de Buenos" con CP `1000`. Sin localidad →
   sin dirección (el domicilio queda en `information`).
4. **Domicilio.** Se intenta separar calle y número ("SARMIENTO 166" →
   `street` + `number`); si no se puede, todo en `street`. Los de relleno
   ("CALLE FALSA 1234") se descartan.
5. **Sin CUIT (GRUPO FERNANDEZ).** `cuit` es obligatorio y único: se omite y
   queda en el reporte.
6. **CUIT ya existentes (3).** Propuesto: no pisar los datos actuales; sólo
   completar campos vacíos.
7. **❓ Inactivas (5).** Propuesto: se importan con `isActive = false`.

## 4. Implementación

Sin migración de esquema ni cambios de API o pantallas.

### Fase 1 — Script de importación
Los datos no van en una migración de Prisma (las migraciones son de esquema y
corren en cada entorno): van en un script versionado y reejecutable.

- [x] Convertir el Excel a `prisma/seeds-data/companies-import.json`, sólo con
      las columnas usadas (Código, Nombre, Razón Social, CUIT, IVA, Activo,
      roles, Domicilio, Localidad, CP, Provincia, Mail, Mail Alternativo,
      Teléfono, Tel. Celular, Observaciones). Ni el Excel ni el JSON se
      versionan (`seeds-data` está en `.gitignore`): hay que copiar el JSON al
      servidor antes de correr en producción. El script falla con un mensaje
      claro si no existe.
- [x] `prisma/import-companies.ts`, con el mismo adaptador que
      `prisma/seed-axle-templates.ts`:
  - Normaliza (trim, mayúsculas de provincia, sin tildes para cruzar ciudades).
  - Valida CUIT con dígito verificador.
  - Upsert por `cuit`; idempotente (reejecutar no duplica empresas,
    direcciones ni contactos).
  - Crea ciudades/provincia faltantes, direcciones y contactos.
  - Todo en transacción por lotes.
  - Modo `--dry-run` (por defecto): no escribe, imprime el reporte.
  - Reporte final: creadas, actualizadas, omitidas (con motivo), ciudades
    creadas.
- [x] Script `npm run import:companies` en `package.json`.

Notas de implementación (Fase 1):
- Datos en `prisma/seeds-data/companies-import.json`. Uso:
  `npm run import:companies` (dry-run), `-- --report <archivo.json>`,
  `-- --apply` para escribir.
- Provincias/ciudades se crean primero; luego empresas en lotes de 50 (una
  transacción por lote). Existentes (por CUIT) sólo se completan: businessName,
  information, rubro, y se agregan dirección/contactos que no estén ya.
  Soft-deleted: se reportan y no se tocan.
- Dry-run contra la base de desarrollo: 1.767 a crear, 3 a actualizar, 1
  omitida (GRUPO FERNANDEZ, sin CUIT), 1 provincia (Salta, code `SA`), 182
  ciudades, 1.379 direcciones, 351 contactos, 0 mails inválidos.
- Provincias y ciudades se crean antes que las empresas y quedan si un lote
  posterior falla; reejecutar es seguro.
- `information` se limita a 191 caracteres (acorta observaciones y domicilio
  con "…"); filas que igual excedan una columna se omiten con motivo.
- Un número final "0" en el domicilio se descarta (queda sin `number`).
- CABA no tiene ciudad en la base: se crea "CABA" con CP 1000.

### Fase 2 — Ejecución y verificación
- [x] Correr `--dry-run` en desarrollo y revisar el reporte con vos.
- [x] Correr en serio en desarrollo; verificar por SQL (conteos) y en la
      pantalla de empresas (búsqueda, detalle, direcciones, contactos).
- [x] Reejecutar para confirmar que no duplica.
- [x] Producción: revisar el formato de CUIT de las empresas existentes
      (el cruce es por texto con guiones), backup, script con `--dry-run` y después real.
- [x] Actualizar `ESTADO-ACTUAL.md` y este plan.

**Notas de ejecución (desarrollo, 11/12/2026):** `npx tsx prisma/import-companies.ts --apply`
(en este shell `npm run import:companies` no encuentra `tsx`). Resultado: 1.767
empresas creadas, 3 completadas (RCM S.A, MANSILLA, RESCONI), 1 omitida
(GRUPO FERNANDEZ, sin CUIT), Salta y 182 ciudades creadas, 1.379 direcciones y
351 contactos. Base después: 1.770 empresas, 292 ciudades, 25 provincias.
Segundo dry-run: 0 a crear, 1.770 sin cambios. Pendiente de limpieza de datos
del origen: TOSTADO y VILLA MARIA quedaron creadas en Tucumán (en el Excel venían
así), y algunas ciudades llevan el departamento en el nombre.

**Notas de ejecución (producción, 12/12/2026):** backup con `mysqldump`
(`backup-antes-import.sql` en el servidor), CUIT existentes con guiones (0 filas
fuera de formato). JSON copiado al contenedor con
`docker compose cp ... sae-backend:/app/prisma/seeds-data/companies-import.json`
y ejecutado con
`docker compose exec -e npm_config_cache=/tmp/.npm sae-backend npx --yes tsx prisma/import-companies.ts [--apply]`
(la imagen no trae `tsx`). Mismos conteos que en desarrollo; el segundo dry-run
dio 0 a crear y 1.770 sin cambios.
