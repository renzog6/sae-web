# Propuesta de unificación de modelos de equipo

**Estado:** aplicada el 11/12/2026, salvo Conese (sección 5). Después se
sumaron las recomendaciones de la sección 7. En producción se aplica con la
migración `20261211125000_unify_equipment_models`.
**Relevado:** 11 de diciembre de 2026, base de desarrollo (166 modelos, 264 equipos).
**Plan:** [PLAN-CATALOGO-EQUIPOS.md](PLAN-CATALOGO-EQUIPOS.md), fase 2.

Cómo leerla: cada fila dice qué pasa con un modelo actual (por su `id`). Lo que
no figura acá **queda igual**: el mismo modelo, sin versión. Las preguntas
marcadas con **❓** necesitan tu respuesta; si no respondés, se aplica lo
propuesto.

Al final, el año queda sólo en cada equipo (ningún equipo pierde el suyo).

## 1. Duplicados: se unifican en un solo modelo

Mismo nombre y marca, creados una vez por año. Los equipos pasan al modelo que
queda y los demás se borran.

| Marca | Modelo | Ids actuales (equipos) | Queda | Se borran |
|---|---|---|---|---|
| Aiello | SR-310 | 111 (0), 128 (0), 132 (5) | 132 | 111, 128 |
| AKRON | EXG-300 | 45 "EXG-300" (2), 108 "EXG 300" (0), 129 "EXG 300" (2) | 45 | 108, 129 |
| Ford | Ranger Raptor 4x4 | 118 (0), 133 (2) | 133 (ver sección 2) | 118 |
| John Deere | 8335R | 119 (0), 120 (2) | 120 | 119 |
| John Deere | DB88 | 102 (0), 103 (2) | 103 | 102 |
| Marcelini | SRC12N2 | 47 "SRC12N2" (1), 46 "SRC12N2/2012" (1) | 47 | 46 |
| Sola y Brusa | Barrandas Volcables 4 Ejes | 123 (0), 131 (4) | 131 | 123 |
| TRAVESIA | H y B 12S | 124 (0), 125 (3) | 125 | 124 |

En Marcelini, "/2012" parece ser el año y no parte del modelo. ❓ Si fuera una
versión distinta, queda como versión "2012" de SRC12N2.

## 2. La versión estaba en el nombre: se separa en modelo + versión

| Marca | Modelo actual (id, equipos) | Modelo nuevo | Versión |
|---|---|---|---|
| Toyota | Hilux 4x2 (22, 14) | Hilux | 4x2 |
| Toyota | Hilux 4x4 (23, 5) | Hilux | 4x4 |
| Ford | Ranger 4x2 (96, 1) | Ranger | 4x2 |
| Ford | Ranger Raptor 4x4 (133, 2) | Ranger | Raptor 4x4 |
| Ford | Ranger 2 (90, 1) | Ranger | — ❓ |
| Scania | G360 B4X2 (26, 1) | G360 | B4X2 |
| Scania | G380 B4x2 (110, 1) | G380 | B4X2 |
| Scania | G410 A4X2 (29, 1) | G410 | A4X2 |
| Scania | G410 A6X2 (30, 1) | G410 | A6X2 |
| Scania | G410 B4X2 (27, 4) | G410 | B4X2 |
| Scania | G420 A4x2 (112, 2) | G420 | A4X2 |
| Scania | G420 A6x2 (135, 1) | G420 | A6X2 |
| Scania | G420 B4x2 (134, 1) | G420 | B4X2 |
| Scania | R400 B4X2 (25, 1) | R400 | B4X2 |
| Scania | R450 A6X2 (28, 1) | R450 | A6X2 |
| BMW | X2 M35I (40, 1) | X2 | M35i |
| BMW | X3 M (41, 1) | X3 | M |
| BMW | X3M40I (115, 1) | X3 | M40i |
| Volkswagen (hoy "Allochis") | Amarok V6 (24, 2) | Amarok | V6 |

- **Hilux:** hoy sólo sabemos 4x2 o 4x4. Si querés versiones como "4x2 CS" o
  "4x4 DC SRV", se crean después desde la pantalla y se asignan a cada unidad.
- **Ranger 2:** ❓ ¿es la segunda generación, una versión o un error de carga?
  La propuesta es modelo Ranger sin versión.
- **Amarok:** la Amarok es de Volkswagen y la marca ya existe (id 50). Se pasa
  a Volkswagen. ❓ ¿"Allochis" es el carrozado o el vendedor? Si no se usa en
  otro lado, la marca queda sin modelos.
- **BMW 483-X125I** (114, 1 equipo): ❓ no corresponde a un nombre de BMW
  conocido. Queda igual hasta que confirmes qué es.

## 3. ❓ Casos para que decidas (la propuesta es dejarlos como modelos separados)

| Marca | Modelos | Pregunta |
|---|---|---|
| AKRON | EXG-300 / EXG-300X | ¿EXG-300X es una versión de EXG-300 o otro modelo? |
| AKRON | E9250 / E9250 FH | ¿FH es una versión de E9250? |
| John Deere | DB83 / DB83R, 8320 / 8320R | La "R" de John Deere suele ser otra serie: se dejan separados. |
| Sola y Brusa / Aiello | 06819ATPMSR14, 06829ACEMSR11, 06819ACEMSR10 | Parecen códigos de homologación, no nombres comerciales. ¿Conocés el modelo? |
| GROSS | "Barranda Volcable 9.30 (D" (1, 4 equipos) | El nombre quedó cortado a 25 caracteres. ¿Cuál es el nombre completo? |

## 4. Modelos "NN" (sin marca): se borran

Los 30 modelos "NN" (ids 137 a 166) tienen un solo equipo cada uno y sólo
guardaban el año. Esos 30 equipos quedan **sin modelo** (`modelId` vacío),
con su tipo y su año como están. Después se les puede asignar un modelo real
desde la edición del equipo.

## 5. Conese "Rural": tipo distinto entre equipo y modelo

El modelo Conese "Rural" (32) es de tipo **Tanque Agua**, pero de sus 7 equipos
4 son **Acoplado Rural** (9NE4SH, 98DLRQ, EV3E2S, ANKZU7) y 3 son Tanque Agua
(4P5ON9, DK2D2L, JBYZIM). Con la nueva validación, un equipo no puede tener un
tipo distinto al de su modelo.

**Aplicado:** "Rural" se renombró "Tanque Rural" (Tanque Agua) y se creó
"Acoplado Rural" (Acoplado Rural) con los 4 acoplados.

Propuesta original: crear el modelo Conese "Rural" de tipo **Acoplado Rural** y pasar ahí
los 4 acoplados. ❓ Como un modelo tiene un solo tipo, el nombre se repite; si
preferís, se llama "Acoplado Rural" y el otro "Tanque Rural".

## 6. Otros arreglos

- **Códigos `NNxxx`:** 79 modelos tienen códigos generados sin significado
  (NN093, NN112…); 40 de ellos siguen existiendo después de la unificación. ❓ Propuesta: dejarlos vacíos. El código es opcional y
  único.
- **Borrado:** los modelos duplicados y los "NN" se **borran** en lugar de
  marcarse como borrados. No tienen repuestos asociados (0 filas en
  `part_equipment_model`) y, si quedaran, chocarían con la regla de nombre
  único por marca.

## Resultado esperado

| | Antes | Después |
|---|---|---|
| Modelos | 166 | 119 |
| Versiones | — | 27 |
| Equipos sin modelo | 0 | 30 (los ex "NN") |
| Equipos con tipo distinto al del modelo | 4 | 0 |
| Equipos con año | 264 | 264 |

## 7. Recomendaciones aplicadas (11/12/2026)

- **Versiones desde la descripción del equipo:** la descripción guarda la
  versión de la cédula. Se usó para Hilux (4x2 CS DX 2.5 TDI, 4x2 CS DX 2.4
  TDI 6MT, 4x4 CS DX 2.4 TDI 6MT, 4x4 DC SR 2.8 TDI 6MT, 4x4 DC SRX 2.8 TDI
  6AT, 4x4 DC SRV 3.0 TDI 5AT, 4x4 DC GR-S IV 2.8 TDI 6AT), Ranger (4x2 CS XL
  Plus 3.0L D, 4x4 DC LTD 3.2L D AT), F100 (4x2 CS XLT 3.9D) y Amarok
  (Highline V6 3.0 258CV, Highline V6 4x4 AT G2). "Raptor 4x4" queda igual.
- **Ford "Ranger 2":** modelo Ranger, versión 4x4 DC LTD 3.2L D AT.
- **BMW "483-X125I":** modelo **X1**, versión **xDrive25i**, deducido del
  motor B48 y del VIN (WBAHT). Confirmar con la cédula; se renombra desde el
  diálogo del modelo.
- **Sin cambios, quedan para el usuario:** EXG-300X y E9250 FH siguen como
  modelos separados; el nombre completo de GROSS "Barranda Volcable 9.30
  (D…"; el nombre comercial de 06819ACEMSR10, 06829ACEMSR11 y 06819ATPMSR14
  (la descripción sólo dice "3 Ejes").
