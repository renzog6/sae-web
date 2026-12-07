// filepath: sae-backend/src/common/decorators/current-user.decorator.ts
import { createParamDecorator, ExecutionContext } from "@nestjs/common";

/**
 * Devuelve el id del usuario autenticado (lo carga JwtStrategy.validate en
 * `request.user`). La autenticación es global (APP_GUARD), así que en rutas
 * protegidas siempre existe; en rutas públicas o tests con bypass puede ser
 * `undefined`.
 */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number | undefined => {
    const request = ctx.switchToHttp().getRequest();
    const id = request?.user?.id;
    return typeof id === "number" ? id : undefined;
  }
);
