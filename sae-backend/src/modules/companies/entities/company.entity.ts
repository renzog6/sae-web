import { ApiProperty } from "@nestjs/swagger";
import { Company as PrismaCompany } from "../../../../generated/prisma/client";
import { Contact } from "@modules/contacts/entities/contact.entity";

export class CompanyBusinessCategory {
    @ApiProperty()
    id: number;

    @ApiProperty()
    name: string;
}

export class Company implements Partial<PrismaCompany> {
    @ApiProperty()
    id: number;

    @ApiProperty()
    cuit: string;

    @ApiProperty()
    name: string;

    @ApiProperty({ required: false })
    businessName?: string;

    @ApiProperty({ required: false })
    information?: string;

    @ApiProperty({
        description: "Rubros de la empresa",
        required: false,
        type: () => [CompanyBusinessCategory],
    })
    businessCategories?: CompanyBusinessCategory[];

    @ApiProperty()
    isOwn: boolean;

    @ApiProperty()
    isActive: boolean;

    @ApiProperty()
    createdAt: Date;

    @ApiProperty()
    updatedAt: Date;

    contacts?: Contact[];
}
