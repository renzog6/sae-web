---
title: Compra y venta de equipos
description: Registrar la compra o la venta de un equipo, en pesos o en moneda extranjera.
module: flota
order: 4
---

> **Importante:** sólo un administrador puede registrar compras y ventas.

Cada equipo admite **una compra** y **una venta**, en cualquier orden: podés cargar la compra de un equipo que ya está en uso o que ya se vendió.

Cada operación cambia el estado del equipo: una **compra** lo deja **Activo** (salvo que ya tenga la venta registrada) y una **venta** lo deja **Vendido**.

## 1. Registrar una operación

1. Entrá en **Equipos › Transacciones** y tocá **Nueva transacción**. También podés hacerlo desde la ficha del equipo: en **Historial** tocá **Registrar compra** o **Registrar venta**, y el equipo ya viene elegido.
2. Elegí la **operación**:
   - **Compra**: la lista de equipos muestra sólo los que **todavía no tienen una compra registrada**.
   - **Venta**: muestra sólo los que **todavía no tienen una venta registrada**.
3. Elegí el **equipo**. Podés buscarlo por tipo, marca, modelo, año o patente.
4. Elegí el **proveedor** (en una compra) o el **cliente** (en una venta). Se busca por nombre o CUIT.
5. Completá la **fecha**, el **importe** y la **moneda**:
   - El importe se escribe con coma decimal; el separador de miles aparece solo (por ejemplo, *1.250.000,50*).
   - En **pesos** el tipo de cambio es 1 y no se edita.
   - En **dólares o euros** el **tipo de cambio** es obligatorio. Debajo se ve a cuánto equivale en pesos.
6. Si querés, agregá una observación (factura, condiciones de pago, estado del equipo).
7. Tocá **Registrar compra** o **Registrar venta**.

Si algo no se puede registrar, el aviso explica el motivo (por ejemplo, que el equipo ya tiene una compra registrada).

## 2. Consultar las operaciones

- **Equipos › Transacciones** lista todas las compras y ventas. Cada fila muestra el equipo como *Camioneta - Toyota* / *Hilux - 2017 - AB123CD*, la empresa, el importe y, si fue en moneda extranjera, el tipo de cambio y el equivalente en pesos. Tocá el equipo para ir a su historial.
- **Exportar Excel** descarga la planilla con las operaciones que muestra la lista: respeta el filtro de **Tipo**, la búsqueda y el orden, pero incluye todas las páginas. Arriba trae la cantidad y el total en pesos de las compras y de las ventas.
- En la ficha del equipo, **Historial › Compras y ventas** muestra sólo sus operaciones.
- En **Equipos**, **Exportar** descarga el listado con la última compra y la última venta de cada equipo (fecha, moneda, importe, tipo de cambio, importe en pesos, proveedor y comprador). En **Incluir** elegí **Solo activos** (por defecto) o **Todos (incluye bajas)**, que suma los retirados y vendidos; la columna **Estado** los distingue.

## 3. Corregir o borrar una operación

En **Equipos › Transacciones**, tocá el lápiz de la fila para **editarla**:

- Se pueden corregir la **fecha**, el **proveedor o cliente**, el **importe**, la **moneda**, el **tipo de cambio** y la **observación**. El equivalente en pesos se recalcula.
- La **operación** (compra o venta) y el **equipo** no se cambian. Si están mal, borrá la operación y registrá otra.

Dentro de la edición está **Borrar compra** (o **Borrar venta**):

- Sólo se puede borrar la **última** operación registrada del equipo. Si después de la compra se registró una venta, primero hay que borrar la venta (y al revés).
- Al borrarla, el equipo vuelve al estado que tenía antes (por ejemplo, de **Vendido** a **Activo**). Las facturas del equipo no se borran.
- No se puede deshacer. En el historial del equipo queda constancia de la corrección o del borrado.

## 4. Facturas

Subí la factura en la ficha del equipo, en **Documentos**, con el tipo **Factura de compra** o **Factura de venta**. Después aparece un botón **Factura** para descargarla:

- en **Equipos › Transacciones**, en la columna **Factura** de la operación;
- en **Historial › Compras y ventas**, debajo de la operación.

Una compra muestra las facturas de compra del equipo y una venta, las de venta. Si el equipo tiene varias, aparece un botón por cada una, con el nombre del archivo.

> **Ojo con la empresa activa:** si tenés elegida una empresa en el selector de la barra superior, el listado y los equipos para elegir son sólo los de esa empresa (por titular). Para operar con un equipo de otro titular, elegí **Todas las empresas**.
