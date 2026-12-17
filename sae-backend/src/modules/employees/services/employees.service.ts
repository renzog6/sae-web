/**
 * @fileoverview Service for managing employee operations in the SAE (Sistema de Administración Empresarial) system
 * @version 1.0.0
 * @author SAE Development Team
 * @since 2024
 *
 * This service handles all employee-related business logic including:
 * - Employee creation with automatic history logging
 * - Employee data retrieval with filtering and pagination
 * - Employee updates with history tracking
 * - Employee deletion (soft delete)
 * - Search functionality across multiple employee fields
 *
 * @extends BaseService
 * @example
 * // Creating a new employee
 * const newEmployee = await employeesService.create({
 *   employeeCode: 'EMP001',
 *   hireDate: '2024-01-15',
 *   categoryId: 1,
 *   positionId: 2,
 *   personId: 3
 * });
 *
 * // Finding all active employees
 * const employees = await employeesService.findAll({
 *   status: EmployeeStatus.ACTIVE,
 *   page: 1,
 *   limit: 10
 * });
 */

// filepath: sae-backend/src/modules/employees/services/employees.service.ts

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import {
  BaseService,
  sortField,
  sortFields,
  textFilters,
  type SortableFields,
} from "@common/services/base.service";
import { BaseResponseDto } from "@common/dto";
import { EmployeeQueryDto } from "../dto/employee-query.dto";
import { CreateEmployeeDto } from "../dto/create-employee.dto";
import {
  EmployeeStatus,
  EmployeeTerminationReason,
  HistoryType,
  SeverityLevel,
} from "../../../../generated/prisma/client";
import { UpdateEmployeeDto } from "../dto/update-employee.dto";
import { assertOwnCompany } from "@common/utils/own-company";
import { HistoryLogService } from "@modules/history/services/history-log.service";
import { CreateEmployeeTerminationDto } from "../dto/create-employee-termination.dto";

@Injectable()
export class EmployeesService extends BaseService<any> {
  protected override supportsSoftDelete = true;

  /**
   * Constructs the EmployeesService
   * @param prisma - Prisma service for database operations
   * @param historyLogService - Service for logging employee history events
   */
  constructor(
    prisma: PrismaService,
    private historyLogService: HistoryLogService
  ) {
    super(prisma);
  }

  /**
   * Returns the Prisma employee model for base service operations
   * @protected
   * @returns {any} Prisma employee model
   */
  /** Campos aceptados en `sortBy` (lista blanca). */
  protected override getSortableFields(): SortableFields {
    return {
      ...sortFields("employeeCode", "hireDate", "endDate", "status", "createdAt"),
      lastName: sortField("person.lastName"),
      firstName: sortField("person.firstName"),
      cuil: sortField("person.cuil"),
      category: sortField("category.name"),
      position: sortField("position.name"),
      company: sortField("company.name"),
    };
  }

  protected getModel() {
    return this.prisma.employee;
  }

  /**
   * Builds search conditions for employee queries
   * Searches across employee code, person's last name, first name, and CUIL
   * @protected
   * @param q - Search query string
   * @returns {Array} Array of Prisma search conditions
   */
  protected buildSearchConditions(q: string) {
    return [
      { employeeCode: { contains: q } },
      { person: { is: { lastName: { contains: q } } } },
      { person: { is: { firstName: { contains: q } } } },
      { person: { is: { cuil: { contains: q } } } },
    ];
  }

  /**
   * Creates a new employee in the system
   * Automatically creates a history log entry for the employee hire
   * @param dto - Employee creation data
   * @returns {Promise<any>} Created employee with related data
   * @throws {PrismaClientKnownRequestError} When database constraints are violated
   *
   * @example
   * // Basic employee creation
   * const employee = await employeesService.create({
   *   employeeCode: 'EMP001',
   *   hireDate: '2024-01-15',
   *   categoryId: 1,
   *   positionId: 2,
   *   personId: 3
   * });
   *
   * // Employee with optional fields
   * const employee = await employeesService.create({
   *   employeeCode: 'EMP002',
   *   information: 'Senior developer with 5 years experience',
   *   status: EmployeeStatus.ACTIVE,
   *   hireDate: '2024-01-15',
   *   companyId: 1,
   *   categoryId: 1,
   *   positionId: 2,
   *   personId: 4
   * });
   */
  async create(dto: CreateEmployeeDto) {
    if (dto.status === EmployeeStatus.TERMINATED) {
      throw new BadRequestException(
        "Create employees as active records; use the termination workflow to record a termination"
      );
    }

    if (dto.companyId) await assertOwnCompany(this.prisma, dto.companyId);

    const employee = await this.prisma.employee.create({
      data: {
        employeeCode: dto.employeeCode,
        information: dto.information,
        status: (dto.status ?? EmployeeStatus.ACTIVE) as any,
        hireDate: new Date(dto.hireDate),
        company: dto.companyId ? { connect: { id: dto.companyId } } : undefined,
        category: { connect: { id: dto.categoryId } },
        position: { connect: { id: dto.positionId } },
        person: { connect: { id: dto.personId } },
      },
      include: {
        company: true,
        category: true,
        position: true,
        person: true,
        vacations: true,
      },
    });

    // Create history log for employee hire
    await this.historyLogService.createLog({
      title: `Nuevo empleado contratado`,
      description: `${employee.person.firstName} ${employee.person.lastName} comenzó a trabajar en la empresa`,
      type: HistoryType.EMPLOYEE_HIRE,
      severity: SeverityLevel.SUCCESS,
      eventDate: employee.hireDate,
      employeeId: employee.id,
      metadata: {
        hireDate: employee.hireDate.toISOString(),
        employeeCode: employee.employeeCode,
        category: employee.category?.name,
        position: employee.position?.name,
      },
    });

    return { data: employee };
  }

  /**
   * Retrieves all employees with optional filtering and pagination
   * Supports status-based filtering and includes related employee data
   * Overrides BaseService to handle relation field sorting properly
   * @param query - Query parameters for filtering, pagination, and sorting
   * @returns {Promise<BaseResponseDto<any>>} Paginated employee list with metadata
   *
   * @example
   * // Get all active employees
   * const result = await employeesService.findAll({
   *   status: EmployeeStatus.ACTIVE
   * });
   *
   * // Get employees with search and pagination
   * const result = await employeesService.findAll({
   *   q: 'John',
   *   page: 1,
   *   limit: 10,
   *   sortBy: 'lastName',
   *   sortOrder: 'asc'
   * });
   */
  // --- Default OrderBy for Employees
  protected override getDefaultOrderBy() {
    return { person: { lastName: "asc" } };
  }

  /**
   * Retrieves all employees with optional filtering and pagination
   * Supports status-based filtering and includes related employee data
   * @param query - Query parameters for filtering, pagination, and sorting
   * @returns {Promise<BaseResponseDto<any>>} Paginated employee list with metadata
   */
  async findAll(
    query: EmployeeQueryDto = new EmployeeQueryDto(),
    companyFilter: Record<string, unknown> = {}
  ): Promise<BaseResponseDto<any>> {
    const include = {
      company: true,
      category: true,
      position: true,
      person: {
        include: {
          address: {
            include: {
              city: {
                include: {
                  province: true,
                },
              },
            },
          },
          contacts: {
            include: {
              contact: true,
            },
          },
        },
      },
      vacations: true,
    };

    /**
     * Handle filtering by position if 'positionId' is present in query.
     * Since BaseService.findAll accepts 'additionalWhere', we can construct it here.
     */
    const additionalWhere: any = {};
    // Filtro por empresa (activa, o habilitadas para un no-ADMIN).
    Object.assign(additionalWhere, companyFilter);
    if (query.positionId) {
      additionalWhere.positionId = query.positionId;
    }
    if (query.status) {
      additionalWhere.status = query.status;
    }
    if (query.categoryId) {
      additionalWhere.categoryId = query.categoryId;
    }


    // Filtros por columna: se combinan con AND (no pisan `q`). En el nombre,
    // cada palabra debe aparecer en el nombre o en el apellido.
    const nameWords = query.fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
    const columnFilters = [
      ...textFilters([
        ["employeeCode", query.employeeCode],
        ["person.cuil", query.cuil],
      ]),
      ...nameWords.map((word) => ({
        OR: [
          { person: { firstName: { contains: word } } },
          { person: { lastName: { contains: word } } },
        ],
      })),
    ];
    if (columnFilters.length) additionalWhere.AND = columnFilters;
    return super.findAll(query, additionalWhere, include);
  }

  /**
   * Retrieves a single employee by ID with all related data
   * @param id - Employee ID
   * @returns {Promise<any>} Employee with related company, category, position, person, and vacation data
   * @throws {NotFoundException} When employee with specified ID is not found
   *
   * @example
   * const employee = await employeesService.findOne(123);
   */
  async findOne(id: number) {
    const include = {
      company: true,
      category: true,
      position: true,
      person: {
        include: {
          address: {
            include: {
              city: {
                include: {
                  province: true,
                },
              },
            },
          },
          contacts: {
            include: {
              contact: true,
            },
          },
        },
      },
      vacations: true,
    };

    return super.findOne(id, include);
  }

  /**
   * Updates an existing employee with the provided data
   * Only updates fields that are explicitly provided in the DTO
   * @param id - Employee ID to update
   * @param dto - Update data
   * @returns {Promise<any>} Updated employee with related data
   * @throws {NotFoundException} When employee with specified ID is not found
   *
   * @example
   * // Update employee status
   * const updated = await employeesService.update(123, {
   *   status: EmployeeStatus.INACTIVE
   * });
   *
   * // Update multiple fields
   * const updated = await employeesService.update(123, {
   *   employeeCode: 'EMP002',
   *   positionId: 3,
   *   information: 'Updated information'
   * });
   */
  async update(id: number, dto: UpdateEmployeeDto) {
    const currentEmployee = (await this.findOne(id)).data;
    if (
      dto.status === EmployeeStatus.TERMINATED &&
      currentEmployee.status !== EmployeeStatus.TERMINATED
    ) {
      throw new BadRequestException(
        "Use the termination workflow to terminate an employee"
      );
    }
    if (
      currentEmployee.status === EmployeeStatus.TERMINATED &&
      typeof dto.status !== "undefined" &&
      dto.status !== EmployeeStatus.TERMINATED
    ) {
      throw new ConflictException(
        "A terminated employee cannot be reactivated through profile editing"
      );
    }

    // Sólo se valida si cambia la empresa: no bloquea editar otros datos de
    // empleados cargados antes de existir la marca de empresa propia.
    if (dto.companyId && dto.companyId !== (currentEmployee as any).companyId) {
      await assertOwnCompany(this.prisma, dto.companyId);
    }

    const employee = await this.prisma.employee.update({
      where: { id },
      data: {
        ...(typeof dto.employeeCode !== "undefined"
          ? { employeeCode: dto.employeeCode }
          : {}),
        ...(typeof dto.information !== "undefined"
          ? { information: dto.information }
          : {}),
        ...(typeof dto.status !== "undefined"
          ? { status: dto.status as any }
          : {}),
        ...(typeof dto.hireDate !== "undefined"
          ? { hireDate: new Date(dto.hireDate as any) }
          : {}),
        ...(typeof dto.companyId !== "undefined"
          ? {
            company: dto.companyId
              ? { connect: { id: dto.companyId } }
              : { disconnect: true },
          }
          : {}),
        ...(typeof dto.categoryId !== "undefined"
          ? { category: { connect: { id: dto.categoryId! } } }
          : {}),
        ...(typeof dto.positionId !== "undefined"
          ? { position: { connect: { id: dto.positionId! } } }
          : {}),
        ...(typeof dto.personId !== "undefined"
          ? { person: { connect: { id: dto.personId! } } }
          : {}),
      },
      include: {
        company: true,
        category: true,
        position: true,
        person: true,
        vacations: true,
      },
    });
    return { data: employee };
  }

  async terminate(
    id: number,
    dto: CreateEmployeeTerminationDto,
    recordedByUserId: number
  ) {
    const employee = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, status: true, hireDate: true },
    });

    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }
    if (employee.status === EmployeeStatus.TERMINATED) {
      throw new ConflictException("Employee is already terminated");
    }
    if (
      dto.reason === EmployeeTerminationReason.OTHER &&
      !dto.notes?.trim()
    ) {
      throw new BadRequestException(
        "Notes are required when the termination reason is OTHER"
      );
    }

    const effectiveDate = new Date(dto.effectiveDate);
    if (Number.isNaN(effectiveDate.getTime())) {
      throw new BadRequestException("The termination date is invalid");
    }

    const toUtcDay = (date: Date) =>
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    const effectiveDay = toUtcDay(effectiveDate);

    if (effectiveDay < toUtcDay(employee.hireDate)) {
      throw new BadRequestException(
        "The termination date cannot be earlier than the hire date"
      );
    }
    if (effectiveDay > toUtcDay(new Date())) {
      throw new BadRequestException(
        "The termination date cannot be in the future"
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const updateResult = await tx.employee.updateMany({
        where: {
          id,
          deletedAt: null,
          status: { not: EmployeeStatus.TERMINATED },
        },
        data: {
          status: EmployeeStatus.TERMINATED,
          endDate: effectiveDate,
        },
      });

      if (updateResult.count !== 1) {
        throw new ConflictException(
          "Employee status changed; reload the employee and try again"
        );
      }

      const termination = await tx.employeeTermination.create({
        data: {
          employeeId: id,
          reason: dto.reason,
          effectiveDate,
          notes: dto.notes?.trim() || null,
          recordedByUserId,
        },
        include: {
          recordedBy: { select: { id: true, name: true } },
        },
      });

      const historyLog = await tx.historyLog.create({
        data: {
          title: "Baja laboral registrada",
          description: null,
          type: HistoryType.EMPLOYEE_TERMINATION,
          severity: SeverityLevel.INFO,
          eventDate: effectiveDate,
          employeeId: id,
          employeeTerminationId: termination.id,
        },
      });

      const updatedEmployee = await tx.employee.findUniqueOrThrow({
        where: { id },
        include: {
          company: true,
          category: true,
          position: true,
          person: true,
          vacations: true,
        },
      });

      return {
        data: {
          employee: updatedEmployee,
          termination,
          historyLog,
        },
      };
    });
  }

  /**
   * Removes an employee from the system (soft delete)
   * @param id - Employee ID to remove
   * @returns {Promise<{message: string}>} Success message
   * @throws {NotFoundException} When employee with specified ID is not found
   *
   * @example
   * const result = await employeesService.remove(123);
   * console.log(result.message); // "Record deleted successfully"
   */
  async remove(id: number): Promise<{ message: string }> {
    return await super.remove(id);
  }

  async getHistory(
    employeeId: number,
    includeTerminationDetails = false
  ) {
    await this.findOne(employeeId);
    const incidents = await this.prisma.employeeIncident.findMany({
      where: { employeeId },
      orderBy: { createdAt: "desc" },
    });

    const logs = await this.historyLogService.findByEntity(
      "employee",
      employeeId,
      includeTerminationDetails
    );

    return {
      incidents,
      logs,
    };
  }
}
