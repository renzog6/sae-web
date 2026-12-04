# Plan: pantalla de asignación de neumáticos

**Estado:** completado (pendiente de commit)
**Última actualización:** 4 de diciembre de 2026

## Objetivo

Profesionalizar `/tires/assignments` para trabajar la flota equipo por equipo
sin abrir diálogos: una columna lateral con los equipos que ya tienen ejes,
filtros por tipo y estado, y el chasis del equipo elegido siempre a la vista.

## Diseño

- **Columna lateral de equipos**, que se puede ocultar (se recuerda la
  preferencia). Contiene:
  - Búsqueda por nombre, patente, código interno o modelo.
  - Filtro por tipo de equipo (Camión, Acoplado, Camioneta…), con contadores.
  - Filtro por estado:
    - Todos.
    - Con posiciones libres.
    - Completos.
    - Sin medidas por eje.
  - Cada equipo muestra nombre, patente, tipo y modelo, la ocupación
    (montados/posiciones) con una barra, y un indicador si hay ejes sin medida.
  - "Incluir equipos sin ejes" (desactivado por defecto) muestra el resto, con
    un acceso para configurarlos.
- **Un único endpoint de resumen**, para no pedir los ejes de cada equipo por
  separado: `GET /equipment-axles/summary/equipment`. Devuelve equipos activos
  con tipo, modelo y marca, cantidad de ejes y posiciones, neumáticos montados
  y ejes sin medida.
- **Área principal**:
  - Encabezado del equipo: nombre, patente, tipo y modelo, ocupación y medidas
    por eje.
  - Accesos a "Configurar ejes" y "Ver neumáticos".
  - Diagrama de chasis y panel de acciones de la posición.
- **URL sincronizada** (`?equipmentId=`), para compartir un enlace o volver
  con el navegador a un equipo.
- **Teclado**: ↑/↓ recorre la lista de equipos.
- Se eliminan `EquipmentInfoCard` y `EquipmentSelectorDialog`, que sólo usaba
  esta pantalla.

## Fases

### Fase 1 — Backend
- [x] `GET /equipment-axles/summary/equipment?includeWithoutAxles=`, resuelto
  con pocas consultas agregadas.
- [x] Regenerar OpenAPI y tipos.

> **Notas de implementación Fase 1 (4/12/2026):**
> - La ruta lleva dos segmentos (`summary/equipment`) para no chocar con
>   `GET /equipment-axles/:id` del controlador base.
> - Tres consultas: ejes (con la cantidad de posiciones), asignaciones abiertas
>   y equipos activos. Responde en unos 150 ms con la base de desarrollo.

### Fase 2 — Frontend
- [x] Hook `useEquipmentTireSummary` y tipo `EquipmentTireSummary`.
- [x] `EquipmentFleetSidebar`: lista con búsqueda, filtros por tipo y estado,
  vista colapsada y navegación por teclado.
- [x] Rediseño de `TireAssignmentsContainer`: encabezado del equipo, diagrama,
  acciones y URL sincronizada; se refresca el resumen tras montar, desmontar o
  rotar.
- [x] Quitar los componentes viejos sin uso.

> **Notas de implementación Fase 2 (4/12/2026):**
> - `components/tire/equipment-fleet-sidebar.tsx`:
>   - La búsqueda ignora acentos y acepta varias palabras.
>   - Los contadores de tipo y de estado se recalculan con los demás filtros.
>   - La preferencia de ocultar se guarda en
>     `localStorage["sae.tireAssignments.sidebarCollapsed"]`.
> - La URL se actualiza con `history.replaceState`, sin navegación de Next.
> - Los diálogos de neumáticos reciben sólo `id` y `name` del equipo, así la
>   pantalla ya no carga el listado completo de equipos.
> - Cambiar ejes o medidas en el configurador también refresca el resumen.
> - El diálogo de montaje consulta el stock al abrirse y sin caché. Antes
>   quedaba en caché 5 minutos y no mostraba neumáticos cargados mientras tanto.

### Fase 3 — Verificación
- [x] Typecheck y lint.
- [x] Navegador: filtros, búsqueda, ocultar y mostrar la columna, selección por
  URL y teclado, y actualización de la ocupación al montar.
- [x] Documentación.

> **Notas de verificación Fase 3 (4/12/2026):**
> - 9 equipos con ejes y 177 con "Incluir equipos sin ejes". El filtro Camion
>   mostró 7, y la búsqueda "cn1", sólo CN10.
> - La columna oculta se mantuvo al recargar. `?equipmentId=7` abrió CN10 y ↓
>   pasó al equipo siguiente, actualizando la URL.
> - Al montar un neumático de prueba en CN10, la ocupación pasó de 0/6 a 1/6
>   en la columna y en el encabezado, sin recargar. El neumático se eliminó.
> - Backend: `tsc` y `lint:check` sin errores. Frontend: `typecheck` correcto y
>   lint sin errores.
