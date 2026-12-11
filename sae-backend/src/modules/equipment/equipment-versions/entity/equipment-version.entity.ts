import { ApiProperty } from "@nestjs/swagger";
import { EquipmentVersion as PrismaEquipmentVersion } from "../../../../../generated/prisma/client";

export class EquipmentVersion implements Partial<PrismaEquipmentVersion> {
  @ApiProperty()
  id: number;

  @ApiProperty()
  modelId: number;

  @ApiProperty()
  name: string;

  @ApiProperty({ required: false })
  code?: string;

  @ApiProperty({ required: false })
  description?: string;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty({ required: false })
  deletedAt?: Date;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
