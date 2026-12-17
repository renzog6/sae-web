import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { ApiError, type ApiClient } from "../api/client.js";
import { EMPLOYEE_STATUS, INCIDENT_TYPE, esKeys, toBackend } from "../mappers/enums.js";
import { employeeCandidate, mapEmployee } from "../mappers/employee.js";
import { filterIncidentsByDate, mapIncident } from "../mappers/incident.js";
import { arrayOf, type Raw } from "../mappers/raw.js";
import { mapVacations } from "../mappers/vacation.js";
import { ToolInputError, apiGet, companyHeader, empresaIdSchema, assertDateRange, limitOf, limiteSchema, listResult, runTool, type ToolContext } from "./common.js";
import { manyResult, resolveByIdOrText, type Resolution } from "./resolve.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const fecha = z.iso.date().describe("Fecha YYYY-MM-DD");

/** Una palabra busca por legajo/apellido/nombre/CUIL (q); varias, por nombre completo (cada palabra debe coincidir). */
export function employeeSearchQuery(text: string): Record<string, string> {
  const t = text.trim();
  return /\s/.test(t) ? { fullName: t } : { q: t };
}

async function resolveEmployee(api: ApiClient, args: { id?: number; q?: string }): Promise<Resolution<Raw>> {
  return resolveByIdOrText<Raw>({
    entity: "empleados",
    id: args.id,
    q: args.q,
    search: async (q) => {
      const res = await apiGet(api, "/api/employees", { ...employeeSearchQuery(q), page: 1, limit: 10 });
      return { items: res.data ?? [], total: res.meta?.total ?? 0 };
    },
    candidate: employeeCandidate,
    exactKeys: (e) => {
      const p = e.person ?? {};
      return [e.employeeCode, `${p.lastName}, ${p.firstName}`, `${p.lastName} ${p.firstName}`, `${p.firstName} ${p.lastName}`];
    },
  });
}

async function loadEmployee(api: ApiClient, found: Extract<Resolution<Raw>, { kind: "found" }>): Promise<Raw> {
  return found.item ?? (await apiGet(api, `/api/employees/${found.id}`)).data;
}

const idOrQ = {
  id: z.number().int().positive().optional().describe("ID del empleado"),
  q: z.string().max(100).optional().describe("Apellido y nombre, o legajo"),
};

export function registerEmpleados(server: McpServer, api: ApiClient, ctx: ToolContext): void {
  server.registerTool(
    "sae_buscar_empleados",
    {
      title: "Buscar empleados",
      description:
        "Busca empleados por texto (legajo, apellido, nombre; con varias palabras deben coincidir todas) y filtros. Devuelve id, legajo, nombre, estado, empresa, categoría, puesto y fechas de ingreso y egreso (sin datos personales). Sólo lectura.",
      inputSchema: z.object({
        q: z.string().max(100).optional().describe("Legajo, apellido y/o nombre"),
        estado: z.enum(esKeys(EMPLOYEE_STATUS)).optional().describe("Estado del empleado"),
        categoriaId: z.number().int().positive().optional().describe("ID de la categoría del empleado"),
        puestoId: z.number().int().positive().optional().describe("ID del puesto del empleado"),
        empresaId: empresaIdSchema,
        limite: limiteSchema,
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_buscar_empleados", "/api/employees", async () => {
        const res = await apiGet(api, "/api/employees", {
          ...(args.q?.trim() ? employeeSearchQuery(args.q) : {}),
          status: toBackend(EMPLOYEE_STATUS, args.estado),
          categoryId: args.categoriaId,
          positionId: args.puestoId,
          page: 1,
          limit: limitOf(args.limite),
        }, companyHeader(args.empresaId));
        return listResult((res.data ?? []).map((e: Raw) => mapEmployee(e)), res.meta?.total ?? 0);
      }),
  );

  server.registerTool(
    "sae_empleado",
    {
      title: "Ficha de un empleado",
      description:
        "Ficha de un empleado: id, legajo, nombre, estado, empresa, categoría, puesto, fecha de ingreso y de egreso. Por defecto SIN datos personales; pedí datosPersonales=true sólo si el usuario necesita DNI, CUIL, fecha de nacimiento, domicilio o contactos. Nunca incluye datos bancarios ni de retenciones. Indicá exactamente uno: \"id\" o \"q\". Sólo lectura.",
      inputSchema: z.object({
        ...idOrQ,
        datosPersonales: z.boolean().optional().describe("Incluir DNI, CUIL, nacimiento, domicilio y contactos (por defecto false)"),
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_empleado", "/api/employees/{id}", async () => {
        const found = await resolveEmployee(api, args);
        if (found.kind === "many") return manyResult("empleados", args.q, found);
        return mapEmployee(await loadEmployee(api, found), { datosPersonales: args.datosPersonales === true });
      }),
  );

  server.registerTool(
    "sae_vacaciones_empleado",
    {
      title: "Vacaciones de un empleado",
      description:
        "Períodos de vacaciones de un empleado con el id de cada período (sirve después para descargar el PDF), tipo (acreditado = días acreditados, tomado = días tomados), año, días, desde, hasta y detalle, más un resumen por año: asignados, tomados y saldo (asignados − tomados). Indicá exactamente uno: \"id\" o \"q\". Filtro opcional por año: con anio devuelve además el total del año (totalDelAnio) y siempre el total de todos los años (totalGeneral). Sólo lectura.",
      inputSchema: z.object({
        ...idOrQ,
        anio: z.number().int().min(1990).max(2100).optional().describe("Año de las vacaciones"),
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_vacaciones_empleado", "/api/employees/{id}", async () => {
        const found = await resolveEmployee(api, args);
        if (found.kind === "many") return manyResult("empleados", args.q, found);
        const employee = await loadEmployee(api, found);
        return { empleado: mapEmployee(employee), ...mapVacations(employee.vacations, args.anio) };
      }),
  );

  server.registerTool(
    "sae_novedades_empleado",
    {
      title: "Novedades de un empleado",
      description:
        "Novedades (incidencias) de un empleado: licencias por enfermedad, medidas disciplinarias, apercibimientos, accidentes, ausencias, etc., con fechas, certificado médico y si la licencia es paga. Filtros opcionales: tipo y rango de fechas desde/hasta (YYYY-MM-DD, fechas de calendario tal como están cargadas; se filtra acá porque el backend no filtra por fecha). Sólo lectura.",
      inputSchema: z.object({
        id: z.number().int().positive().describe("ID del empleado"),
        tipo: z.enum(esKeys(INCIDENT_TYPE)).optional().describe("Tipo de novedad"),
        desde: fecha.optional(),
        hasta: fecha.optional(),
        limite: limiteSchema,
      }),
      annotations: READ_ONLY,
    },
    (args) =>
      runTool(ctx, "sae_novedades_empleado", "/api/employee-incidents/by-employee/{employeeId}", async () => {
        assertDateRange(args.desde, args.hasta);
        // Verifica que el empleado exista (sin devolver sus datos).
        try {
          await apiGet(api, `/api/employees/${args.id}`);
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) throw new ToolInputError(`No se encontró el empleado con id ${args.id}.`);
          throw error;
        }
        // limit=0 trae todas las novedades de UN empleado (pocas); el recorte se hace acá.
        const res = await apiGet(api, `/api/employee-incidents/by-employee/${args.id}`, {
          type: toBackend(INCIDENT_TYPE, args.tipo),
          limit: 0,
        });
        const all = filterIncidentsByDate(arrayOf(res), args.desde, args.hasta);
        all.sort((a, b) => String(b.startDate ?? b.createdAt).localeCompare(String(a.startDate ?? a.createdAt)));
        return listResult(all.slice(0, limitOf(args.limite)).map(mapIncident), all.length);
      }),
  );
}
