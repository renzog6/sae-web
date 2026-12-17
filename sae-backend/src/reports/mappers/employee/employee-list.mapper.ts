import { Injectable } from "@nestjs/common";
import { PrismaService } from "@prisma/prisma.service";
import { calculateTenure } from "@common/utils/date.util";
import { formatAddress } from "../utils/address.util";
import { mapEmployeeStatus } from "../utils/status.util";

const TERMINATION_REASON_LABELS: Record<string, string> = {
  RESIGNATION: "Renuncia",
  DISMISSAL: "Despido",
  RETIREMENT: "Jubilación",
  END_OF_CONTRACT: "Fin de contrato",
  OTHER: "Otro",
};

/**
 * Maps employee list data for reports.
 * @param filters Optional filters (status, categoryId, positionId)
 * @returns Array of employee data objects
 * @throws InternalServerErrorException if data mapping fails
 */
@Injectable()
export class EmployeeListMapper {
  constructor(private readonly prisma: PrismaService) { }

  async map(filters: Record<string, any>) {
    const { status, categoryId, positionId, companyIds } = filters;

    const whereClause: any = {};
    if (status) whereClause.status = mapEmployeeStatus(status);
    if (categoryId) whereClause.categoryId = Number(categoryId);
    if (positionId) whereClause.positionId = Number(positionId);
    // Empresas del alcance (lo fija el servidor; ausente = ADMIN con "Todas":
    // sin filtro).
    if (Array.isArray(companyIds)) {
      whereClause.companyId = { in: companyIds.map(Number) };
    }

    const employees = await this.prisma.employee.findMany({
      where: whereClause,
      include: {
        person: {
          include: {
            address: { include: { city: { include: { province: true } } } },
            contacts: {
              include: {
                contact: true,
              },
            },
          },
        },
        position: true,
        category: true,
        // Última baja registrada: fecha y motivo de la columna "Baja".
        terminations: { orderBy: { effectiveDate: "desc" }, take: 1 },
      },
      orderBy: { person: { lastName: "asc" } },
    });

    return employees.map((employee) => {
      const phoneContact = employee.person.contacts.find(
        (c) => c.contact.type === "PHONE"
      );
      const emailContact = employee.person.contacts.find(
        (c) => c.contact.type === "EMAIL"
      );

      return {
        id: employee.id,
        employeeCode: employee.employeeCode,
        name: `${employee.person.lastName} ${employee.person.firstName}`,
        dni: employee.person.dni,
        birthDate: employee.person.birthDate.toISOString().split("T")[0],
        age: calculateTenure(employee.person.birthDate),
        cuil: employee.person.cuil,
        hireDate: employee.hireDate.toISOString().split("T")[0],
        seniority: calculateTenure(
          employee.hireDate,
          employee.status === "TERMINATED" ? employee.endDate : undefined
        ),
        position: employee.position.name,
        category: employee.category.name,
        address: formatAddress(employee.person.address),
        phone: phoneContact?.contact.value || "N/A",
        email: emailContact?.contact.value || "N/A",
        status: employee.status,
        ...this.terminationFields(employee),
      };
    });
  }

  /** Fecha y motivo de baja; vacíos si el empleado no está de baja. */
  private terminationFields(employee: {
    status: string;
    endDate: Date | null;
    terminations: { reason: string; effectiveDate: Date }[];
  }) {
    if (employee.status !== "TERMINATED") {
      return { terminationDate: null, terminationReason: "" };
    }
    const termination = employee.terminations[0];
    const date = employee.endDate ?? termination?.effectiveDate ?? null;
    return {
      terminationDate: date ? date.toISOString().split("T")[0] : null,
      terminationReason: termination
        ? (TERMINATION_REASON_LABELS[termination.reason] ?? termination.reason)
        : "",
    };
  }
}
