---
title: Montar, rotar y desmontar neumáticos
description: Operación diaria sobre el chasis: montaje, rotación, inspección y desmontaje.
module: neumaticos
order: 2
---

Todas las operaciones se hacen sobre el **diagrama del chasis** del equipo. Cualquier usuario puede montar, rotar, inspeccionar y desmontar.

## Abrir el chasis de un equipo

- Desde **Flota › Neumáticos › Asignaciones**, elegí el equipo en la lista de la izquierda. Con las flechas ↑ y ↓ se recorre la lista.
- O desde la ficha del equipo: sección **Ejes**, botón **Asignar neumáticos**.

Si el equipo no aparece, probablemente no tiene ejes: ver [Ejes de un equipo](/help/ejes-de-un-equipo).

Tocá una posición del diagrama. A la derecha aparece el panel de **Acciones del neumático** con lo que hay montado y los botones disponibles.

## Montar un neumático

1. Elegí una posición vacía y tocá **Asignar neumático**.
2. Elegí el neumático en **Neumático disponible**. Se puede buscar por número de serie.
   - Sólo aparece el stock de la **medida del eje**. Para ver otros, marcá **Mostrar otras medidas**; el sistema avisa si la medida no coincide.
3. Cargá los **kilómetros al inicio**: el odómetro del equipo en ese momento.
4. Cargá la **fecha de montaje** y, si querés, notas.
5. Confirmá.

Una posición tiene un solo neumático a la vez, y un neumático está montado en un solo lugar.

## Rotar un neumático

La rotación mueve un neumático montado a otra posición y deja registro del tramo recorrido.

1. Elegí la posición del neumático y tocá **Rotar**.
2. Elegí el tipo:
   - **Intra-equipo**: a otra posición del mismo equipo.
   - **Inter-equipo**: a otro equipo. Elegí el **equipo destino**.
3. Elegí la **posición destino**.
4. Cargá los **kilómetros al momento de la rotación** (odómetro del equipo de origen).
5. Si es inter-equipo, cargá también los **kilómetros del equipo destino**.

Al rotar se cierra el tramo anterior: los kilómetros recorridos se suman al neumático. Si el neumático estaba de **auxilio**, ese tramo no suma kilómetros.

## Inspeccionar

1. Elegí la posición y tocá **Inspeccionar**.
2. Cargá la fecha, la **presión (PSI)**, la **profundidad de banda (mm)** y observaciones.

Las inspecciones quedan en **Neumáticos › Inspecciones** y en el historial del neumático.

## Desmontar

1. Elegí la posición y tocá **Desmontar**.
2. Cargá los **kilómetros al final** y la **fecha de desmontaje**.
3. Elegí el **nuevo estado** del neumático:

| Estado | Cuándo |
| --- | --- |
| En stock | Vuelve al depósito para volver a usarse. |
| En reparación | Va a la gomería. |
| En recapado | Se manda a recapar. |
| Dado de baja | No se usa más. |

> **Tip:** cada montaje, rotación, inspección y desmontaje queda registrado con el usuario que lo hizo. Los reportes de **Flota › Reportes** muestran los eventos y los kilómetros de cada neumático.
