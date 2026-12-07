// filepath: sae-frontend/lib/hooks/useTireStock.ts
import { useQuery } from "@tanstack/react-query";
import { TiresService } from "@/lib/api/tires/tires.service";
import type { Tire } from "@/lib/types/domain/tire";

/**
 * Stock frente a demanda por medida. La clave empieza con "tires": montar,
 * desmontar o cargar neumáticos (que invalidan ["tires"]) lo refrescan.
 */
export function useTireStockSummary() {
  return useQuery({
    queryKey: ["tires", "stockSummary"],
    queryFn: () => TiresService.getStockSummary(),
    staleTime: 30 * 1000,
  });
}

/** Neumáticos en stock de una medida; se piden al desplegar la medida. */
export function useTiresInStockBySize(sizeId: number, enabled: boolean) {
  return useQuery({
    queryKey: ["tires", "list", { status: "IN_STOCK", sizeId, limit: 0 }],
    queryFn: () =>
      TiresService.getAll({ status: "IN_STOCK", sizeId, limit: 0 }),
    enabled,
    select: (res): Tire[] => res?.data ?? [],
    staleTime: 30 * 1000,
  });
}
