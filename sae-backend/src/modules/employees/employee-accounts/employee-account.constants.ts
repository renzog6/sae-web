import {
  EmployeeAccountCategory,
  EmployeePaymentMethod,
} from "../../../../generated/prisma/client";

export const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
export const POSITIVE_MONEY = /^\d{1,13}(?:\.\d{1,2})?$/;
export const SIGNED_MONEY = /^-?\d{1,13}(?:\.\d{1,2})?$/;

/**
 * Lado del movimiento según la categoría. Las categorías `EITHER` reciben el
 * importe con signo: positivo es haber (a favor del empleado), negativo es debe.
 */
export const CATEGORY_SIDE: Record<
  EmployeeAccountCategory,
  "DEBIT" | "CREDIT" | "EITHER"
> = {
  SALDO_INICIAL: "EITHER",
  HABERES: "CREDIT",
  PAGO: "DEBIT",
  ADELANTO: "DEBIT",
  OTRO_PAGO: "CREDIT",
  DESCUENTO: "DEBIT",
  AJUSTE: "EITHER",
};

/** Categorías que exigen medio de pago */
export const CATEGORIES_WITH_PAYMENT_METHOD: ReadonlySet<EmployeeAccountCategory> =
  new Set([EmployeeAccountCategory.PAGO, EmployeeAccountCategory.ADELANTO]);

export const CATEGORY_LABELS: Record<EmployeeAccountCategory, string> = {
  SALDO_INICIAL: "Saldo inicial",
  HABERES: "Haberes",
  PAGO: "Pago",
  ADELANTO: "Adelanto",
  OTRO_PAGO: "Otro pago",
  DESCUENTO: "Descuento",
  AJUSTE: "Ajuste",
};

export const PAYMENT_METHOD_LABELS: Record<EmployeePaymentMethod, string> = {
  DEPOSITO_CA: "Depósito caja de ahorro",
  DEPOSITO_CJ: "Depósito cuenta judicial",
  EFECTIVO: "Efectivo",
};
