// filepath: sae-frontend/lib/hooks/useAxleTireSizes.ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EquipmentAxlesService } from "@/lib/api/equipments/equipment-axles.service";
import { TireSizesService } from "@/lib/api/tires/tire-sizes.service";
import { invalidateEquipmentAxleQueries } from "@/lib/hooks/useAxleTemplates";
import type {
  EquipmentTireSummary,
  SetAxleTireSizesDto,
} from "@/lib/types/domain/equipment";
import type { TireSize } from "@/lib/types/domain/tire";

/** Todas las medidas de neumático, ordenadas por código, para selectores. */
export function useTireSizeOptions() {
  return useQuery({
    queryKey: ["tireSizes", "options"],
    queryFn: () => TireSizesService.getAll({ limit: 0 }),
    select: (res): TireSize[] =>
      [...((res as any)?.data ?? [])].sort((a: TireSize, b: TireSize) =>
        a.mainCode.localeCompare(b.mainCode, "es", { numeric: true })
      ),
    staleTime: 5 * 60 * 1000,
  });
}

/** Asigna/limpia la medida de varios ejes de un equipo. */
export function useSetAxleTireSizes(equipmentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: SetAxleTireSizesDto) =>
      EquipmentAxlesService.setTireSizes(equipmentId, dto),
    onSuccess: () => invalidateEquipmentAxleQueries(qc, equipmentId),
  });
}

/** Copia las medidas por eje desde otro equipo. */
export function useCopyAxleTireSizes(equipmentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sourceEquipmentId: number) =>
      EquipmentAxlesService.copyTireSizesFrom(equipmentId, sourceEquipmentId),
    onSuccess: () => invalidateEquipmentAxleQueries(qc, equipmentId),
  });
}

/** Clave base del resumen de flota (invalidar tras montar/desmontar/rotar). */
export const EQUIPMENT_TIRE_SUMMARY_KEY = ["equipmentTireSummary"] as const;

/** Equipos con ejes: ocupación de posiciones y ejes sin medida. */
export function useEquipmentTireSummary(includeWithoutAxles = false) {
  return useQuery<EquipmentTireSummary[]>({
    queryKey: [...EQUIPMENT_TIRE_SUMMARY_KEY, { includeWithoutAxles }],
    queryFn: () => EquipmentAxlesService.getTireSummary(includeWithoutAxles),
    staleTime: 30 * 1000,
    placeholderData: (prev) => prev,
  });
}
