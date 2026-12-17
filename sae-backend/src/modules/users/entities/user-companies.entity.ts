import { ApiProperty } from "@nestjs/swagger";

export class EnabledCompany {
  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  cuit: string;
}

export class MyCompaniesData {
  @ApiProperty({ type: [EnabledCompany] })
  companies: EnabledCompany[];

  @ApiProperty({
    type: Number,
    nullable: true,
    description: "Empresa activa guardada (null = Todas)",
  })
  activeCompanyId: number | null;

  @ApiProperty({ description: "Empresa por defecto del usuario" })
  defaultCompanyId: number;
}

export class MyCompaniesResponse {
  @ApiProperty({ type: MyCompaniesData })
  data: MyCompaniesData;
}

export class UserCompaniesData {
  @ApiProperty({
    type: [EnabledCompany],
    description:
      "Empresas habilitadas del usuario (un ADMIN: todas las propias)",
  })
  companies: EnabledCompany[];

  @ApiProperty()
  defaultCompanyId: number;

  @ApiProperty({ description: "true si el usuario es ADMIN (acceso total)" })
  isAdmin: boolean;
}

export class UserCompaniesResponse {
  @ApiProperty({ type: UserCompaniesData })
  data: UserCompaniesData;
}
