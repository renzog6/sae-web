import { BaseController } from "@common/controllers/base.controller";
import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
  Delete,
  Req,
} from "@nestjs/common";
import { Roles, Role } from "@common/decorators/roles.decorator";
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiBearerAuth, ApiParam } from "@nestjs/swagger";
import type { Request } from "express";
import {
  CompanyScopeInput,
  type CompanyScopeRequest,
} from "@common/decorators/company-scope.decorator";
import { CompanyScopeService } from "@common/company-scope/company-scope.service";

import { EmployeesService } from "../services/employees.service";
import { Employee } from "../entities/employee.entity";
import { CreateEmployeeDto } from "../dto/create-employee.dto";
import { UpdateEmployeeDto } from "../dto/update-employee.dto";
import { EmployeeQueryDto } from "../dto/employee-query.dto";
import { JwtAuthGuard } from "@auth/guards/jwt-auth.guard";
import { RolesGuard } from "@common/guards/roles.guard";
import { CreateEmployeeTerminationDto } from "../dto/create-employee-termination.dto";

type AuthenticatedRequest = Request & { user: { id: number; role: Role } };

@ApiTags("employees")
@Controller("employees")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class EmployeesController extends BaseController<Employee> {
  constructor(
    private readonly employeesService: EmployeesService,
    private readonly companyScope: CompanyScopeService
  ) {
    super(employeesService, Employee, "Employee");
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Create a new employee" })
  @ApiBody({ type: CreateEmployeeDto })
  @ApiResponse({ status: 201, description: "Employee created successfully" })
  override create(@Body() dto: CreateEmployeeDto) {
    return this.employeesService.create(dto);
  }

  @Post(":id/termination")
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Register an employee termination" })
  @ApiParam({ name: "id", type: "number" })
  @ApiBody({ type: CreateEmployeeTerminationDto })
  @ApiResponse({ status: 201, description: "Employee termination recorded" })
  @ApiResponse({ status: 400, description: "Termination data is invalid" })
  @ApiResponse({ status: 404, description: "Employee not found" })
  @ApiResponse({ status: 409, description: "Employee is already terminated" })
  terminate(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CreateEmployeeTerminationDto,
    @Req() request: AuthenticatedRequest
  ) {
    return this.employeesService.terminate(id, dto, request.user.id);
  }

  @Get()
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "Get all employees" })
  @ApiResponse({ status: 200, description: "List of employees retrieved successfully" })
  override async findAll(
    @Query() query: EmployeeQueryDto,
    @CompanyScopeInput() scopeInput?: CompanyScopeRequest
  ) {
    const filter = scopeInput
      ? CompanyScopeService.filterWhere(
          await this.companyScope.resolveInput(scopeInput),
          scopeInput.user.role
        )
      : {};
    return this.employeesService.findAll(query, filter);
  }

  @Put(":id")
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Update an employee" })
  @ApiBody({ type: UpdateEmployeeDto })
  @ApiResponse({ status: 200, description: "Employee updated successfully" })
  override update(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateEmployeeDto
  ) {
    return this.employeesService.update(id, dto);
  }

  @Delete(":id")
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Delete employee" })
  @ApiParam({ name: "id", type: "number" })
  override remove(@Param("id", ParseIntPipe) id: number) {
    return super.remove(id);
  }

  @Get(":id/history")
  @Roles(Role.ADMIN, Role.USER)
  @ApiOperation({ summary: "Get employee history" })
  @ApiParam({ name: "id", type: "number" })
  @ApiResponse({ status: 200, description: "Employee history retrieved successfully" })
  getHistory(
    @Param("id", ParseIntPipe) id: number,
    @Req() request: AuthenticatedRequest
  ) {
    return this.employeesService.getHistory(
      id,
      request.user.role === Role.ADMIN
    );
  }
}

