// filepath: sae-backend/src/reports/strategies/equipment/equipment-list.strategy.ts

import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { ReportStrategy } from "../report-strategy.interface";
import { ReportType } from "@reports/core/report-type.enum";
import { GenerateReportDto } from "@reports/dto/generate-report.dto";
import { EquipmentListMapper } from "@reports/mappers/equipment/equipment-list.mapper";
import {
  createReportContext,
  ReportColumn,
} from "@reports/core/report-context";

const center = { data: { alignment: "center" } };
const MONEY = "#,##0.00";

/** Columnas de una operación (compra o venta), como el Excel histórico. */
function transactionColumns(
  prefix: "purchase" | "sale",
  label: string,
  companyHeader: string,
): ReportColumn[] {
  return [
    {
      key: `${prefix}Date`,
      header: `${label} fecha`,
      width: 12,
      type: "date",
      format: "dd/mm/yyyy",
      style: center,
    },
    {
      key: `${prefix}Currency`,
      header: `${label} moneda`,
      width: 10,
      type: "string",
    },
    {
      key: `${prefix}Amount`,
      header: `${label} importe`,
      width: 15,
      type: "number",
      format: MONEY,
    },
    {
      key: `${prefix}ExchangeRate`,
      header: `${label} TC`,
      width: 10,
      type: "number",
      format: MONEY,
    },
    {
      key: `${prefix}AmountARS`,
      header: `${label} importe ARS`,
      width: 16,
      type: "number",
      format: MONEY,
    },
    {
      key: `${prefix}Company`,
      header: companyHeader,
      width: 25,
      type: "string",
    },
  ];
}

@Injectable()
export class EquipmentListStrategy implements ReportStrategy {
  readonly type = ReportType.EQUIPMENT_LIST;
  private readonly logger = new Logger(EquipmentListStrategy.name);

  constructor(private readonly mapper: EquipmentListMapper) {}

  async buildContext(dto: GenerateReportDto) {
    this.logger.log(`Building context for equipment list report`);

    const filters = dto.filter ?? {};

    // -------- VALIDACIONES --------
    if (
      filters.categoryId &&
      (isNaN(+filters.categoryId) || +filters.categoryId <= 0)
    ) {
      throw new BadRequestException("Invalid categoryId");
    }

    if (filters.typeId && (isNaN(+filters.typeId) || +filters.typeId <= 0)) {
      throw new BadRequestException("Invalid typeId");
    }

    if (filters.scope && !["active", "all"].includes(filters.scope)) {
      throw new BadRequestException("Invalid scope (active | all)");
    }

    // -------- LOAD DATA --------
    const rows = await this.mapper.map(filters);

    if (rows.length === 0) {
      this.logger.warn(
        `No equipment found for filters: ${JSON.stringify(filters)}`,
      );
    } else {
      this.logger.log(`Retrieved ${rows.length} equipment records`);
    }

    // -------- CONTEXTO NUEVO --------
    return createReportContext({
      title: dto.title ?? "Equipos",
      rows,

      styles: {
        header: {
          bold: true,
          alignment: "center",
        },
      },

      columns: [
        { key: "internalCode", header: "Código", width: 12, type: "string" },
        { key: "name", header: "Nombre", width: 15, type: "string" },
        { key: "category", header: "Categoría", width: 18, type: "string" },
        { key: "type", header: "Tipo", width: 18, type: "string" },
        { key: "year", header: "Año", width: 8, type: "number", style: center },
        { key: "brand", header: "Marca", width: 18, type: "string" },
        { key: "model", header: "Modelo", width: 20, type: "string" },
        { key: "version", header: "Versión", width: 15, type: "string" },
        {
          key: "description",
          header: "Descripción",
          width: 30,
          type: "string",
        },
        { key: "chassis", header: "Chasis", width: 25, type: "string" },
        { key: "engine", header: "Motor", width: 20, type: "string" },
        { key: "licensePlate", header: "Patente", width: 12, type: "string" },
        {
          key: "observation",
          header: "Observación",
          width: 30,
          type: "string",
        },
        { key: "fuelType", header: "Combustible", width: 14, type: "string" },
        { key: "owner", header: "Titular", width: 25, type: "string" },
        { key: "status", header: "Estado", width: 16, type: "string" },
        ...transactionColumns("purchase", "Compra", "Proveedor"),
        ...transactionColumns("sale", "Venta", "Comprador"),
      ],

      metadata: {
        fileName: "equipos",
        totalRecords: rows.length,
        filters,
        generatedAt: new Date().toISOString(),
      },
    });
  }
}
