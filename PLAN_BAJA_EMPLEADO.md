# Plan de implementación: baja de empleados

## Alcance

Implementar el registro de baja laboral con motivo y fecha efectiva, conservar el legajo y los documentos, reflejar el evento en el historial y dejar preparada la evolución futura hacia recontrataciones. La recontratación no forma parte de esta entrega.

## Seguimiento

- [x] Revisar el ciclo actual de empleados, historial, permisos y documentación.
- [x] Añadir persistencia tipada del motivo/fecha de baja y relacionarla con el empleado y el usuario que la registra.
- [x] Implementar una operación de baja protegida para administradores, con validación y escritura transaccional de estado, baja e historial.
- [x] Consolidar la ruta de historial del empleado y devolver/renderizar las bajas en su cronología.
- [x] Añadir el diálogo y botón de baja al perfil, actualizar tipos, etiquetas y caché del frontend.
- [x] Crear y aplicar la migración aditiva; regenerar Prisma y sincronizar OpenAPI.
- [x] Ejecutar las pruebas, lint y verificaciones de build/typecheck aplicables; corregir cualquier regresión.
- [x] Actualizar los README raíz, backend y frontend con las rutas y el flujo implementado.
- [x] Marcar el plan completo después de comprobar el resultado final.

## Decisiones de diseño

- `Employee.status` y `Employee.endDate` representan el estado laboral vigente; `deletedAt` sigue reservado para borrado lógico.
- La baja no se registra como `EmployeeIncident`.
- Cada baja se guarda como registro estructurado, asociado al empleado y al usuario autenticado que la registró; también genera un `HistoryLog` relacionado directamente en la misma transacción para mostrar una sola entrada enriquecida en la cronología.
- El motivo, las observaciones y el usuario que registró la baja sólo se incluyen en el historial detallado de `ADMIN`; `USER` ve el evento general sin esos datos de RR. HH.
- La recontratación se posterga. En una etapa posterior se modelarán períodos laborales para conservar cada alta y baja sin sobrescribir el historial.
- La ruta `GET /employees/:id/history` tendrá una sola implementación canónica.

## Verificación prevista

- Rechazar bajas sin motivo/fecha, anteriores al ingreso, duplicadas y realizadas por usuarios sin rol administrador.
- Confirmar que empleado, registro de baja y evento de historial se guardan juntos o no se guardan.
- Confirmar que la baja no marca el registro como eliminado y que aparece en detalle, listado filtrado e historial.
- Verificar generación Prisma/OpenAPI y ejecutar validaciones backend/frontend sin restablecer ni reseedear la base local.

## Resultado y advertencias

- Implementación, generación de contratos, lint, builds, typecheck y ocho pruebas unitarias completados.
- No se ejecutó ningún reset ni seed de la base local.
- `prisma migrate dev` detectó que la base local ya contiene `20261106170000_create_treasury_tables`, cuya migración no está en este checkout, y solicitó un reset. Se canceló esa operación; se revisó el diff contra la base y se aplicó sólo la migración aditiva de bajas con `prisma migrate deploy`.
- La migración de bajas quedó aplicada. El aviso de historial faltante de tesorería sigue pendiente y debe reconciliarse antes de volver a usar `prisma migrate dev` en esa base.
