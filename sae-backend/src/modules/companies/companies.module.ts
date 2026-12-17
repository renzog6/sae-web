import { Module } from "@nestjs/common";
import { CompaniesService } from "./services/companies.service";
import { CompaniesController } from "./controllers/companies.controller";
import { PrismaModule } from "@prisma/prisma.module";
import { BusinessCategoriesModule } from "./business-categories/business-categories.module";


@Module({
  imports: [
    PrismaModule,
    BusinessCategoriesModule,
  ],
  controllers: [CompaniesController],
  providers: [CompaniesService],
  exports: [CompaniesService],
})
export class CompaniesModule { }
