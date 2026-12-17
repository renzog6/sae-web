import { Controller, Get, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { DashboardService } from "./dashboard.service";
import {
  CompanyScopeInput,
  type CompanyScopeRequest,
} from "@common/decorators/company-scope.decorator";
import { CompanyScopeService } from "@common/company-scope/company-scope.service";

@ApiTags("dashboard")
@ApiBearerAuth()
@Controller("dashboard")
export class DashboardController {
  constructor(
    private readonly service: DashboardService,
    private readonly companyScope: CompanyScopeService
  ) {}

  @Get("summary")
  @ApiOperation({
    summary: "Resumen del tablero de inicio",
    description:
      "Conteos de personal, equipos y neumáticos. Respeta la empresa activa (X-Company-Id); sin encabezado, consolidado. Para ADMIN suma tesorería pendiente, el estado de la liquidación del mes anterior y los saldos de las cuentas del personal.",
  })
  async summary(
    @Req() req: { user?: { role?: string } },
    @CompanyScopeInput() scopeInput: CompanyScopeRequest
  ) {
    const scope = await this.companyScope.resolveInput(scopeInput);
    return this.service.summary(
      req.user?.role,
      CompanyScopeService.filterWhere(scope, req.user?.role ?? "USER")
    );
  }
}
