# Plan: neumáticos auxiliares (auxilios)

**Estado:** completado (pendiente de commit)
**Última actualización:** 4 de diciembre de 2026

## Objetivo

Registrar 1 o 2 auxilios por equipo (por ejemplo, una camioneta) con el mismo
historial que las ruedas: montar, rotar a una rueda y desmontar, sin que el
auxilio cuente como rueda ni sume kilómetros mientras viaja de auxilio.

## Decisiones de diseño

- **Un eje de tipo `SPARE`** con 1 o 2 posiciones (`SP1`, `SP2`). Así se
  reutilizan el ledger de `TireAssignment`, los eventos, la rotación y la
  medida por eje, sin cambiar las restricciones ni las consultas que llegan al
  equipo a través del eje. Hacer opcional `TirePositionConfig.axleId` exigía
  ese cambio y no aportaba más.
- **No se numeran**: `positionNumber` queda en null; las ruedas siguen siendo
  1..N y el diagrama muestra los auxilios como A1 y A2.
- **No suman km**: al cerrar un tramo en un auxilio (desmontar o rotar desde
  él) no se suma el delta a `totalKm`. El evento lo indica (`spare` o
  `fromSpare`, `kmAdded: 0`).
- **Ocupación separada**: el resumen de flota cuenta `spareCount` y
  `spareMountedCount` aparte, así un equipo sin auxilio montado no aparece con
  posiciones libres.
- **Un solo eje de auxilios por equipo y por plantilla**. Para pasar de 1 a 2
  se quita y se vuelve a agregar, siempre que no tenga historial.

## Fase 1 — Backend

- [x] `AxleType.SPARE` y `TirePosition.SP1`/`SP2`, con migración.
- [x] Validaciones: 1 o 2 posiciones, claves `SP1`/`SP2` sólo en el eje
  `SPARE`, un eje de auxilios por equipo y por plantilla; no se puede convertir
  un eje a auxilio ni al revés.
- [x] Numeración: los auxilios quedan con `positionNumber` null, en equipos y
  plantillas.
- [x] Desmontar y rotar desde un auxilio no suman km.
- [x] Resumen de flota con `spareCount` y `spareMountedCount`.
- [x] `DELETE /equipment-axles/equipment/:equipmentId/spare` (ADMIN), sólo sin
  historial.
- [x] Regenerar OpenAPI y tipos.

> **Notas de implementación Fase 1 (4/12/2026):**
> - Migración `20261204150000_spare_axles`: sólo agrega valores a los enums.
> - Reglas en `src/modules/equipment/equipment-axles/spare-axle.ts`.
> - `Tire.position` guarda `SP1`/`SP2`. El valor viejo `SPARE` se conserva para
>   datos anteriores.

## Fase 2 — Frontend

- [x] Diagrama: recuadro "Auxilio" detrás del chasis, con A1/A2 y su medida.
- [x] Configurador del equipo: panel "Auxilios" para agregar 1 o 2 (con la
  medida de los ejes si todos usan la misma) o quitarlos.
- [x] Ajuste manual y editor de plantillas: tipo "Auxilio" con 1 o 2
  posiciones; en la plantilla va siempre al final y no consume número de eje.
- [x] Asignaciones: ocupación de ruedas y de auxilio por separado, chip "Aux"
  en las medidas, ícono en la columna y filtro "Sin auxilio".

## Fase 3 — Verificación

- [x] Typecheck y lint de backend y frontend.
- [x] API: segundo eje de auxilios (409), 3 auxilios (400), `SP1` en un eje
  común (400), quitar con historial (409).
- [x] Navegador y API, en CA12 (Hilux):
  - Agregar 1 auxilio desde el configurador: `SP1` sin número.
  - Montar en A1 con 1000 km: ruedas 0/4 y auxilio 1/1.
  - Rotar a la posición 1 con 1500 km: el neumático sigue en 0 km.
  - Desmontar con 2000 km: suma 500 km.
  - Montar de nuevo en A1 (2000) y desmontar (2600): sigue en 500 km.
  - Quitar el auxilio desde el configurador.
  - Editor de plantillas con un auxilio, sin guardar.
- [x] Datos de prueba eliminados.

## Fuera de alcance, para más adelante

- Reporte de equipos sin auxilio o con el auxilio vencido por antigüedad.
- Auxilios en el modelo o plantilla por defecto (por ejemplo, Camioneta con
  auxilio).
