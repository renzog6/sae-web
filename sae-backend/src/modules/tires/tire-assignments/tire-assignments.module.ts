import { Module } from "@nestjs/common";
import { TireAssignmentsService } from "./tire-assignments.service";
import { TireAssignmentsController } from "./tire-assignments.controller";
import { PrismaService } from "@prisma/prisma.service";

@Module({
  controllers: [TireAssignmentsController],
  providers: [
    TireAssignmentsService,
    PrismaService,
  ],
  exports: [TireAssignmentsService],
})
export class TireAssignmentsModule { }
