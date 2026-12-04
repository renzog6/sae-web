import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { Observable, map } from "rxjs";
import { Prisma } from "../../../generated/prisma/client";

/**
 * Convierte los `Prisma.Decimal` de la respuesta en texto ("1234.50").
 *
 * `ClassSerializerInterceptor` recorre las instancias de clase y las vuelve
 * objetos planos, así que un Decimal llegaba al cliente como `{ d, e, s }`
 * en vez de pasar por su `toJSON`. Este interceptor debe registrarse después
 * de aquél: Nest aplica los `map` de respuesta en orden inverso, de modo que
 * éste corre primero.
 */
@Injectable()
export class DecimalSerializerInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((body) => serializeDecimals(body)));
  }
}

export function serializeDecimals(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Prisma.Decimal.isDecimal(value)) return value.toString();
  if (value instanceof Date || Buffer.isBuffer(value) || ArrayBuffer.isView(value)) {
    return value;
  }
  if (seen.has(value)) return value;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) value[i] = serializeDecimals(value[i], seen);
    return value;
  }
  // Sólo objetos planos (o resultados de Prisma); no tocar streams ni clases ajenas
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    record[key] = serializeDecimals(record[key], seen);
  }
  return record;
}
