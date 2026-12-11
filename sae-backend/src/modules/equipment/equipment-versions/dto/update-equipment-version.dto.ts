import { OmitType, PartialType } from "@nestjs/swagger";
import { CreateEquipmentVersionDto } from "./create-equipment-version.dto";

/** El modelo de una versión no cambia: los equipos que la usan dependen de él. */
export class UpdateEquipmentVersionDto extends PartialType(
  OmitType(CreateEquipmentVersionDto, ["modelId"] as const)
) {}
