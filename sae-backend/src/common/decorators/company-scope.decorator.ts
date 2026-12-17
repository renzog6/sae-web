import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { COMPANY_HEADER, ScopeUser } from "../company-scope/company-scope.service";

export interface CompanyScopeRequest {
  user: ScopeUser;
  rawHeader: string | string[] | undefined;
}

/**
 * Extrae el usuario autenticado y el encabezado `X-Company-Id` del pedido. Un
 * decorador de parámetro no puede inyectar servicios, así que el controlador
 * lo pasa a `CompanyScopeService.resolve(input.user, input.rawHeader)`, que
 * devuelve `{ activeCompanyId, companyIds }` y lanza 403/400 si corresponde.
 * Uso: `async list(@CompanyScopeInput() scope: CompanyScopeRequest)`.
 */
export const CompanyScopeInput = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CompanyScopeRequest => {
    const request = ctx.switchToHttp().getRequest();
    return {
      user: request.user,
      rawHeader: request.headers?.[COMPANY_HEADER],
    };
  }
);
