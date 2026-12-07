import { Controller, Get, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { DashboardService } from "./dashboard.service";

@ApiTags("dashboard")
@ApiBearerAuth()
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get("summary")
  @ApiOperation({
    summary: "Resumen del tablero de inicio",
    description:
      "Conteos de personal, equipos y neumáticos. Para ADMIN suma tesorería pendiente, el estado de la liquidación del mes anterior y los saldos de las cuentas del personal.",
  })
  summary(@Req() req: { user?: { role?: string } }) {
    return this.service.summary(req.user?.role);
  }
}
