import { Module } from "@nestjs/common";
import { TireInspectionsService } from "./tire-inspections.service";
import { TireInspectionsController } from "./tire-inspections.controller";
import { PrismaService } from "@prisma/prisma.service";

@Module({
  controllers: [TireInspectionsController],
  providers: [
    TireInspectionsService,
    PrismaService,
  ],
  exports: [TireInspectionsService],
})
export class TireInspectionsModule { }
