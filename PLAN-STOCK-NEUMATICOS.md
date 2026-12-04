# Plan: pantalla de stock de neumáticos

**Estado:** completado
**Última actualización:** 4 de diciembre de 2026

## Objetivo

Convertir `/tires/stock` en un tablero de **stock frente a demanda por
medida**: cuánto hay en depósito, cuánto vuelve de taller, cuánto pide la flota
según la medida de cada eje y dónde falta.

## Problemas de la pantalla actual

- Pide sólo 100 neumáticos: con más stock, el total queda mal.
- Acordeones anidados (medida → marca → modelo) y paginación de 5 medidas: se
  ve poco y hay que abrir mucho.
- No muestra demanda: las medidas por eje ya dicen qué medida usa cada
  posición, pero no se aprovecha.
- No lleva a los neumáticos ni a los equipos que necesitan esa medida.

## Diseño

- **Un endpoint de resumen**, `GET /tires/stock/summary`, calculado con pocas
  consultas agregadas. Por medida devuelve:
  - Stock: total en depósito, separado en nuevos y recapados.
  - En taller: en reparación y en recapado (vuelven al stock).
  - Montados.
  - Demanda de la flota: posiciones con esa medida (sin auxilios), cuántas
    tienen neumático y cuántas están libres. Los auxilios se informan aparte.
  - Desglose del stock por marca y modelo.
  - Equipos con posiciones libres de esa medida.
- **Indicadores**: en stock (nuevos y recapados), en taller, posiciones libres
  en la flota y medidas con faltante.
- **Tabla por medida** con estado de cobertura:
  - Faltante: hay posiciones libres y el stock no alcanza.
  - Justo: el stock cubre las libres sin sobrante.
  - Cubierto: sobra stock.
  - Sin demanda: ninguna posición de la flota usa esa medida.
- **Filtros**: búsqueda (medida, alias, marca, modelo) y estado de cobertura,
  con contadores.
- **Detalle desplegable por medida**:
  - Marcas y modelos con su cantidad.
  - Neumáticos en stock (serie, modelo, km, recapados, ingreso), con enlace a
    la ficha. Se piden al abrir, filtrados por medida.
  - Equipos con posiciones libres, con enlace a la asignación del equipo.

## Fases

### Fase 1 — Backend
- [x] `GET /tires/stock/summary`.
- [x] Regenerar OpenAPI y tipos.

### Fase 2 — Frontend
- [x] Tipos, servicio y hook.
- [x] Indicadores, filtros y tabla por medida.
- [x] Detalle desplegable con modelos, neumáticos y equipos.

### Fase 3 — Verificación
- [x] Typecheck y lint.
- [x] Navegador con datos de prueba (y limpieza después).
- [x] Documentación.

## Notas de implementación

- Backend: `TireStockService` (`src/modules/tires/tire-stock.service.ts`).
  Cinco consultas en paralelo: conteo por modelo y estado, recapados en stock,
  modelos, medidas y posiciones de ejes con medida en equipos activos (con su
  asignación abierta). Los neumáticos descartados o dados de baja no cuentan.
  Como `TireModel.sizeId` es obligatorio, no hace falta un grupo "Sin medida".
- Cobertura: `NO_DEMAND` si no hay posiciones de esa medida; `SHORTAGE` si las
  libres superan el stock; `EXACT` si son iguales; `COVERED` si sobra. El orden
  pone primero los faltantes más grandes. Los auxilios vacíos se informan pero
  no cuentan como faltante.
- Frontend: `components/tire/tire-stock-view.tsx` y `lib/hooks/useTireStock.ts`.
  El resumen usa la clave `["tires", "stockSummary"]`, así que se invalida con
  cualquier mutación de neumáticos. Los neumáticos de una medida se piden al
  desplegarla (`GET /tires?status=IN_STOCK&sizeId=&limit=0`).
- En celular se ocultan las columnas En taller, Montados, Flota, los alias y
  el detalle del faltante, para que la tabla entre sin desplazamiento.
- Se quitaron `framer-motion`, el tope de 100 neumáticos y la paginación de
  medidas.
- Verificado en el navegador con neumáticos `QA-STOCK-*` y medidas temporales
  en los ejes de CN10, que después se borraron.
