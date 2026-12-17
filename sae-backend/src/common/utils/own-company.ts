import { BadRequestException, NotFoundException } from "@nestjs/common";

/** Cliente mínimo (PrismaService o transacción) para consultar empresas. */
interface CompanyReader {
  company: {
    findFirst(args: {
      where: { id: number; deletedAt: null };
      select: { id: true; isOwn: true };
    }): Promise<{ id: number; isOwn: boolean } | null>;
  };
}

/**
 * Valida que la empresa exista, no esté borrada y sea una empresa propia.
 * Lanza 404 si no existe y 400 si es un tercero.
 */
export async function assertOwnCompany(
  client: CompanyReader,
  companyId: number,
  message = "La empresa debe ser una empresa propia"
): Promise<void> {
  const company = await client.company.findFirst({
    where: { id: companyId, deletedAt: null },
    select: { id: true, isOwn: true },
  });
  if (!company) throw new NotFoundException("Empresa no encontrada");
  if (!company.isOwn) throw new BadRequestException(message);
}
