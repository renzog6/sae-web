import { NotFoundException } from "@nestjs/common";
import { Prisma } from "../../../../generated/prisma/client";

/**
 * Bloquea las filas de los empleados (`SELECT ... FOR UPDATE`) para serializar
 * las escrituras en sus cuentas corrientes. Ordena los ids para que dos
 * transacciones concurrentes los tomen en el mismo orden y no se bloqueen
 * entre sí.
 */
export async function lockEmployees(tx: Prisma.TransactionClient, employeeIds: number[]) {
  const ids = [...new Set(employeeIds)].sort((a, b) => a - b);
  if (ids.length === 0) return;
  const rows = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM employees WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE
  `;
  if (rows.length !== ids.length) throw new NotFoundException("Empleado no encontrado");
}
