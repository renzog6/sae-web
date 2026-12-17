import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { Observable } from "rxjs";
import {
  COMPANY_HEADER,
  CompanyScopeService,
} from "./company-scope.service";

/**
 * Resuelve `X-Company-Id` una vez por pedido y deja en `request.user` las
 * empresas del alcance: `companyIds` (habilitadas ∩ activa) y
 * `activeCompanyId`. Pensado para controladores cuyos servicios reciben
 * `req.user` como actor (Tesorería). Corre después del guard JWT.
 */
@Injectable()
export class CompanyScopeInterceptor implements NestInterceptor {
  constructor(private readonly companyScope: CompanyScopeService) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest();
    if (request.user) {
      request.user = await this.companyScope.scopedUser({
        user: request.user,
        rawHeader: request.headers?.[COMPANY_HEADER],
      });
    }
    return next.handle();
  }
}
