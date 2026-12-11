import { Module } from "@nestjs/common";
import { PrismaModule } from "@prisma/prisma.module";
import { EquipmentVersionService } from "./equipment-version.service";
import { EquipmentVersionController } from "./equipment-version.controller";

@Module({
  imports: [PrismaModule],
  controllers: [EquipmentVersionController],
  providers: [EquipmentVersionService],
  exports: [EquipmentVersionService],
})
export class EquipmentVersionsModule {}
