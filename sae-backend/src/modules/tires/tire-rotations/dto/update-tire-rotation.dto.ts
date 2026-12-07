import { OmitType, PartialType } from "@nestjs/swagger";
import { CreateTireRotationDto } from "./create-tire-rotation.dto";

export class UpdateTireRotationDto extends PartialType(
  OmitType(CreateTireRotationDto, ["toPositionConfigId", "toKmAtStart"] as const)
) {}
