---
title: Ejes de un equipo
description: Armar los ejes y posiciones con una plantilla o a mano, medidas por eje y auxilios.
module: flota
order: 3
---

Los **ejes** definen las posiciones donde se montan los neumáticos. Sin ejes, un equipo no puede tener neumáticos asignados.

Se configuran en la ficha del equipo, sección **Ejes**. Ahí se ve el diagrama del chasis con la configuración actual.

> **Importante:** configurar ejes, medidas y auxilios es tarea de administradores.

## Opción A: desde una plantilla (recomendada)

Una **plantilla** es una configuración de ejes ya armada (por ejemplo, *Semirremolque 3 ejes duales*). Aplicarla crea todos los ejes y posiciones en un paso.

1. En **Ejes**, dejá elegida la pestaña **Desde plantilla**.
2. Buscá la plantilla. Las que corresponden al tipo del equipo aparecen marcadas como sugeridas.
3. Tocá la plantilla para seleccionarla y revisá el resumen: cantidad de ejes y ruedas.
4. Tocá **Aplicar al equipo**.

Si el equipo ya tenía ejes, el sistema pide confirmación porque **reemplaza** la configuración actual. Sólo se puede reemplazar si ninguna posición tuvo neumáticos asignados nunca; si hay historial, ajustá los ejes a mano.

Las plantillas se crean y editan en **Equipos › Plantillas de Ejes** (enlace **Administrar plantillas**).

## Opción B: ajuste manual

Sirve para equipos con una configuración poco común, o para agregar un eje a uno que ya tiene historial.

1. Elegí la pestaña **Ajuste manual**.
2. Completá el eje:
   - **Orden del eje**: 1 es el delantero; no se puede repetir en el mismo equipo.
   - **Tipo de eje** y **cantidad de ruedas**.
   - **Medida de neumático** (opcional, ver abajo) y una descripción.
3. Revisá las **posiciones** que se generan, con su clave y su lado (izquierdo, derecho, interno, externo).
4. Mirá la vista previa del diagrama y guardá.

Las ruedas de cada eje se numeran en orden físico: izquierda exterior, izquierda interior, derecha interior, derecha exterior.

## Medidas de neumáticos por eje

En el panel **Medidas de neumáticos** se elige la medida que usa cada eje y se toca **Guardar medidas**.

- Al montar un neumático, el sistema ofrece sólo el stock de la **medida del eje**.
- Si un eje no tiene medida, se ofrece todo el stock.
- Se puede montar otra medida: el sistema avisa, pero no lo impide.

Con **Copiar de otro equipo** se copian las medidas de un equipo igual. Se copian los ejes que coinciden en orden, tipo y cantidad de ruedas.

## Auxilios

En el panel **Auxilios** se agregan 1 o 2 ruedas de auxilio (**Agregar 1 auxilio** / **Agregar 2 auxilios**).

- Se montan y rotan como cualquier rueda, pero **no se numeran** con las ruedas.
- Mientras un neumático está de auxilio **no suma kilómetros**.
- Un auxilio sólo se puede quitar si nunca tuvo neumáticos asignados.

Con los ejes listos, el botón **Asignar neumáticos** lleva a montar las ruedas: ver [Montar, rotar y desmontar neumáticos](/help/montaje-de-neumaticos).
