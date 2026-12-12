import { OmitType, PartialType } from "@nestjs/swagger";
import { CreateEquipmentTransactionDto } from "./create-equipment-transaction.dto";

/**
 * Corrección de una compra o venta: fecha, empresa, importe, moneda, tipo de
 * cambio y observación. El tipo y el equipo no se cambian (para eso se borra
 * la operación y se registra otra).
 */
export class UpdateEquipmentTransactionDto extends PartialType(
  OmitType(CreateEquipmentTransactionDto, ["type", "equipmentId"] as const)
) {}
