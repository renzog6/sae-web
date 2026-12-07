// filepath: sae-frontend/lib/hooks/useAxleTireSizes.ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EquipmentAxlesService } from "@/lib/api/equipments/equipment-axles.service";
import { TireSizesService } from "@/lib/api/tires/tire-sizes.service";
import { invalidateEquipmentAxleQueries } from "@/lib/hooks/useAxleTemplates";
import { buildAxleSlots } from "@/lib/utils/axle-layout";
import { AxleType } from "@/lib/types/shared/enums";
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

/** Agrega el eje de auxilios (1 o 2 posiciones SP1/SP2) al final del equipo. */
export function useAddSpareAxle(equipmentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      count: 1 | 2;
      order: number;
      tireSizeId?: number | null;
    }) =>
      EquipmentAxlesService.createWithPositions({
        axle: {
          equipmentId,
          order: args.order,
          axleType: AxleType.SPARE,
          wheelCount: args.count,
          description: args.count === 1 ? "Auxilio" : "Auxilios",
          tireSizeId: args.tireSizeId ?? null,
        },
        positions: buildAxleSlots(args.order, AxleType.SPARE, args.count),
      }),
    onSuccess: () => invalidateEquipmentAxleQueries(qc, equipmentId),
  });
}

/** Quita el eje de auxilios (sólo si nunca tuvo neumáticos). */
export function useRemoveSpareAxle(equipmentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => EquipmentAxlesService.removeSpareAxle(equipmentId),
    onSuccess: () => invalidateEquipmentAxleQueries(qc, equipmentId),
  });
}
