import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { EquipmentOwnershipReason } from "../../../../generated/prisma/client";

export class EquipmentOwnershipCompany {
  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  cuit: string;
}

export class EquipmentOwnershipUser {
  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;
}

export class EquipmentOwnership {
  @ApiProperty()
  id: number;

  @ApiProperty()
  equipmentId: number;

  @ApiProperty()
  companyId: number;

  @ApiProperty({ type: EquipmentOwnershipCompany })
  company: EquipmentOwnershipCompany;

  @ApiPropertyOptional({
    type: String,
    format: "date-time",
    nullable: true,
    description: "null = desde siempre o desconocido",
  })
  startDate: Date | null;

  @ApiPropertyOptional({
    type: String,
    format: "date-time",
    nullable: true,
    description: "null = titular actual",
  })
  endDate: Date | null;

  @ApiProperty({ enum: EquipmentOwnershipReason })
  reason: EquipmentOwnershipReason;

  @ApiPropertyOptional({ type: String, nullable: true })
  observation: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  userId: number | null;

  @ApiPropertyOptional({ type: EquipmentOwnershipUser, nullable: true })
  user: EquipmentOwnershipUser | null;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt: Date;

  @ApiProperty({ type: String, format: "date-time" })
  updatedAt: Date;
}
