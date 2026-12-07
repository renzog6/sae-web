// filepath: sae-backend/src/modules/history/controllers/history-log.controller.ts
import { Controller, Post, Body, Param } from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
} from "@nestjs/swagger";
import { EmployeeIncidentService } from "@modules/employees/services/employee-incident.service";
import { CreateEmployeeIncidentDto } from "@modules/employees/dto/create-employee-incident.dto";

@ApiTags("history-logs")
@Controller("employees/:employeeId/history")
export class HistoryLogController {
  constructor(private employeeIncidentService: EmployeeIncidentService) {}

  @Post("incidents")
  @ApiOperation({
    summary: "Create employee incident",
    description: "Creates a new incident record for the specified employee.",
  })
  @ApiParam({
    name: "employeeId",
    type: "number",
    description: "Unique identifier of the employee",
  })
  @ApiBody({ type: CreateEmployeeIncidentDto })
  @ApiResponse({
    status: 201,
    description: "Employee incident created successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Bad request - Invalid data provided",
  })
  @ApiResponse({ status: 404, description: "Employee not found" })
  async createIncident(
    @Param("employeeId") employeeId: string,
    @Body() createIncidentDto: CreateEmployeeIncidentDto
  ) {
    return this.employeeIncidentService.create({
      ...createIncidentDto,
      employeeId: parseInt(employeeId),
    });
  }
}
