// filepath: sae-backend/src/modules/equipment/axle-templates/axle-templates.module.ts
import { Module } from "@nestjs/common";
import { PrismaModule } from "@prisma/prisma.module";
import { AxleTemplatesController } from "./axle-templates.controller";
import { AxleTemplatesService } from "./axle-templates.service";

@Module({
  imports: [PrismaModule],
  controllers: [AxleTemplatesController],
  providers: [AxleTemplatesService],
  exports: [AxleTemplatesService],
})
export class AxleTemplatesModule {}
