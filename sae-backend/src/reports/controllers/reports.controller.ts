// filepath: sae-backend/src/reports/controllers/reports.controller.ts
import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Res,
} from "@nestjs/common";
import { Response } from "express";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { ReportsService } from "../services/reports.service";
import { GenerateReportDto } from "../dto/generate-report.dto";
import {
  CompanyScopeInput,
  type CompanyScopeRequest,
} from "@common/decorators/company-scope.decorator";
import { CompanyScopeService } from "@common/company-scope/company-scope.service";

@ApiTags("Reports")
@Controller("reports")
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly companyScope: CompanyScopeService
  ) {}

  @Post("generate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Generate a report",
    description:
      "Generates a report in the specified format with optional filters",
  })
  @ApiResponse({
    status: 200,
    description: "Report file downloaded successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid request parameters",
  })
  @ApiResponse({
    status: 500,
    description: "Internal server error during report generation",
  })
  async generate(
    @Body() dto: GenerateReportDto,
    @Res() res: Response,
    @CompanyScopeInput() scopeInput: CompanyScopeRequest
  ) {
    // Empresa activa (X-Company-Id): la fija el servidor, nunca el cliente.
    const scope = await this.companyScope.resolveInput(scopeInput);
    const { companyIds: _ignored, ...filter } = dto.filter ?? {};
    void _ignored;
    const where = CompanyScopeService.filterWhere(scope, scopeInput.user.role);
    dto.filter =
      "companyId" in where
        ? { ...filter, companyIds: scope.companyIds }
        : filter;
    const result = await this.reportsService.generate(dto);

    res.setHeader("Content-Type", result.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.fileName}"`
    );
    res.send(result.buffer);
  }
}
