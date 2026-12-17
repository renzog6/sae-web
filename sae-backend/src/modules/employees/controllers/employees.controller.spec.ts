import type { Request } from "express";
import { Role } from "@common/decorators/roles.decorator";
import { EmployeesService } from "../services/employees.service";
import { CompanyScopeService } from "@common/company-scope/company-scope.service";
import { EmployeesController } from "./employees.controller";

describe("EmployeesController history access", () => {
  it.each([
    [Role.ADMIN, true],
    [Role.USER, false],
  ])("returns termination details for %s: %s", async (role, includeDetails) => {
    const employeesService = {
      getHistory: jest.fn().mockResolvedValue({ incidents: [], logs: [] }),
    };
    const controller = new EmployeesController(
      employeesService as unknown as EmployeesService,
      {} as CompanyScopeService
    );
    const request = {
      user: { id: 5, role },
    } as Request & { user: { id: number; role: Role } };

    await controller.getHistory(7, request);

    expect(employeesService.getHistory).toHaveBeenCalledWith(
      7,
      includeDetails
    );
  });
});
