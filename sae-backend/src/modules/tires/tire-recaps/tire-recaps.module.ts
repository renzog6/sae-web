import { Module } from "@nestjs/common";
import { TireRecapsService } from "./tire-recaps.service";
import { TireRecapsController } from "./tire-recaps.controller";
import { PrismaService } from "@prisma/prisma.service";

@Module({
  controllers: [TireRecapsController],
  providers: [
    TireRecapsService,
    PrismaService,
  ],
  exports: [TireRecapsService],
})
export class TireRecapsModule { }
