# Plan: medidas de neumáticos por eje

**Estado:** Fases 1–3 completadas (pendiente de commit)
**Última actualización:** 4 de diciembre de 2026

## Objetivo

Definir qué medida de neumático usa cada equipo para que la asignación muestre
sólo los neumáticos en stock compatibles. Un equipo puede usar medidas
distintas: una camioneta puede llevar una adelante y otra atrás, y un tractor
agrícola, delanteras chicas y traseras grandes.

## Decisiones de diseño

- **La medida se define por eje, no por equipo**. Así lo hacen los sistemas de
  gestión de flotas (por ejemplo, RTA Fleet guarda el tipo de eje y la medida
  de cada eje). Todas las posiciones del eje, simples o duales, heredan la
  medida del eje.
- **Opcional**: un eje sin medida no filtra. Muestra todo el stock e invita a
  definirla.
- **Equivalencias**: se comparan por `TireSize.id`. Los nombres alternativos de
  la misma medida (`14.9R46 ≡ 380/90R46`) ya están en `TireSizeAlias`, así que
  no hace falta configurarlos aparte.
- **Plantillas**: `AxleTemplateAxle.tireSizeId` es opcional y se copia al
  aplicar la plantilla. Sirve, por ejemplo, para una plantilla "Hilux". Las
  plantillas genéricas lo dejan vacío, porque la misma configuración se usa en
  modelos con medidas distintas.
- **Copiar de otro equipo**: las flotas repiten modelos. Se pueden copiar las
  medidas de otro equipo emparejando ejes por `order`, siempre que coincidan
  el tipo de eje y la cantidad de ruedas.
- **Montar una medida distinta no se bloquea: se avisa**. Así ocurre ya con
  los pares duales de distinta medida. Se responde en `warnings`, se muestra
  como toast y queda en la metadata del `TireEvent`. El diálogo filtra por
  defecto y permite "Mostrar otras medidas" para casos excepcionales.

## Fase 1 — Backend

- [x] Esquema:
  - `EquipmentAxle.tireSizeId` y `AxleTemplateAxle.tireSizeId`, ambos
    opcionales.
  - Relaciones con `TireSize`, con `onDelete: SetNull`.
  - Migración.
- [x] Ejes de equipo:
  - `tireSizeId` en los DTO de creación, actualización y `with-positions`.
  - `tireSize` incluido en las respuestas de ejes y posiciones.
- [x] `PUT /equipment-axles/equipment/:equipmentId/tire-sizes` (ADMIN):
  asigna medidas por eje en bloque y valida que los ejes sean del equipo y que
  las medidas existan.
- [x] `POST /equipment-axles/equipment/:equipmentId/tire-sizes/copy-from/:sourceId`
  (ADMIN): copia las medidas emparejando ejes por orden, tipo y cantidad de
  ruedas. Informa qué ejes se copiaron y cuáles no coincidieron.
- [x] Plantillas: `tireSizeId` por eje en crear, actualizar y duplicar; se copia
  al aplicar; `tireSize` incluido en las respuestas.
- [x] `GET /tires?sizeId=`: filtra por la medida del modelo.
- [x] Montar: si el eje tiene medida y el neumático es de otra, devolver un
  aviso y guardarlo en el evento.
- [x] Regenerar OpenAPI y los tipos del frontend.

> **Notas de implementación Fase 1 (4/12/2026):**
> - Migración `20261204120000_axle_tire_sizes`: agrega `tire_size_id` a
>   `equipment_axles` y `axle_template_axles` con `ON DELETE SET NULL`.
> - Los ejes de equipo y de plantilla responden `tireSize { id, mainCode }`.
>   `GET /equipment-axles/positions/equipment/:id` incluye `axle.tireSize`, que
>   usa el diálogo de montaje.
> - Una medida inexistente devuelve 400 en ejes y 404 en plantillas, en lugar
>   de un error de FK.
> - Copiar responde `{ data, copied, skipped }`. Cada eje omitido indica el
>   motivo: falta en el origen, otro tipo o cantidad de ruedas, o el origen no
>   tiene medida.

## Fase 2 — Frontend

- [x] Tipos: `tireSizeId` y `tireSize` en ejes de equipo y de plantilla;
  filtro `sizeId` en la consulta de neumáticos.
- [x] `ChassisAxleDiagram` muestra la medida junto a la etiqueta del eje.
- [x] Configurador del equipo: panel "Medidas por eje" con un selector por eje
  (ADMIN), guardado en bloque y "Copiar de otro equipo" (primero los del mismo
  modelo).
- [x] Ajuste manual y editor de plantillas: selector opcional de medida por eje.
- [x] Diálogo de montaje:
  - Filtra el stock por la medida del eje en el backend; también corrige el
    tope de 50 neumáticos.
  - Indica la medida requerida.
  - Interruptor "Mostrar otras medidas".
  - Toast con los avisos.

> **Notas de implementación Fase 2 (4/12/2026):**
> - `components/equipment/axle-tire-sizes-panel.tsx`:
>   - Un selector por eje, con borrador local, "Guardar" y "Descartar".
>   - "Copiar de otro equipo" busca en todos los equipos y lista primero los
>     del mismo modelo.
>   - Va en `/equipments/[id]/axle-configurator`, debajo del diagrama actual.
> - Hooks en `lib/hooks/useAxleTireSizes.ts`: `useTireSizeOptions`,
>   `useSetAxleTireSizes` y `useCopyAxleTireSizes`.
> - Diálogo de montaje:
>   - Muestra la medida del eje y la consulta usa `sizeId` y `limit: 0`.
>   - "Mostrar otras medidas" marca en ámbar las que no coinciden.
>   - El toast de avisos se titula "Atención: revisá la medida".
>   - Se quitó una consulta de equipos que no se usaba.
> - Editor de plantillas: la descripción de cada eje pasa a su propia fila para
>   que la medida entre en pantallas angostas.

## Fase 3 — Verificación

- [x] Typecheck, lint y build de backend y frontend.
- [x] Navegador:
  - Definir medidas en un equipo de dos medidas.
  - Copiar las medidas a otro equipo.
  - Montar con filtro.
  - Montar otra medida con aviso.
  - Plantilla con medidas aplicada.
- [x] Limpiar los datos de prueba y actualizar README, ESTADO-ACTUAL.md y este
  plan.

> **Notas de verificación Fase 3 (4/12/2026):**
> - En CN10, medidas por eje desde la UI: 400/55R22.5 adelante y 380/90R46
>   atrás. El diagrama muestra la medida en cada eje.
> - Copia de CN10 a CN03 (mismo modelo): se copió el eje 1; el eje 2 se omitió
>   porque tiene 2 ruedas en CN03 y 4 en CN10, y el toast lo indicó.
> - Montaje en la posición 1: sólo se ofreció el neumático de 400/55R22.5. Con
>   "Mostrar otras medidas" se montó uno de 11L-15SL y apareció el aviso
>   "Medida distinta a la del eje 1…".
> - Por API: una plantilla con medidas se aplicó a CN11 y copió las medidas por
>   eje; una medida inexistente devolvió 404.
> - Se eliminaron los datos de prueba: neumáticos QA, la plantilla, los ejes de
>   CN11 y las medidas de CN10 y CN03.
> - Backend: `tsc` y `lint:check` correctos. Frontend: `typecheck` correcto y
>   lint sin errores.

## Fuera de alcance, para más adelante

- Varias medidas homologadas por eje, como medidas alternativas reales que no
  son alias.
- Reporte de demanda por medida (posiciones de la flota que usan cada medida)
  frente al stock, para planificar compras.
- Índice de carga y velocidad mínimos por eje.
