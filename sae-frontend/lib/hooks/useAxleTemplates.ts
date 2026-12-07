// filepath: sae-frontend/lib/hooks/useAxleTemplates.ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxleTemplatesService } from "@/lib/api/equipments/axle-templates.service";
import type {
  AxleTemplateQueryParams,
  CreateAxleTemplateDto,
  UpdateAxleTemplateDto,
} from "@/lib/types/domain/axle-template";

const KEY = "axleTemplates";

/** Invalida todo lo que depende de la configuración de ejes de un equipo. */
export function invalidateEquipmentAxleQueries(
  qc: ReturnType<typeof useQueryClient>,
  equipmentId?: number
) {
  qc.invalidateQueries({ queryKey: ["equipmentAxles"] });
  qc.invalidateQueries({ queryKey: ["equipmentTireSummary"] });
  qc.invalidateQueries({
    queryKey: equipmentId
      ? ["tirePositions", "byEquipment", equipmentId]
      : ["tirePositions"],
  });
  if (equipmentId) {
    qc.invalidateQueries({ queryKey: ["equipments", "detail", equipmentId] });
  }
}

export function useAxleTemplates(params: AxleTemplateQueryParams = {}) {
  return useQuery({
    queryKey: [KEY, "list", params],
    queryFn: () => AxleTemplatesService.list({ limit: 0, ...params }),
    select: (res) => res?.data ?? [],
  });
}

export function useAxleTemplate(id?: number) {
  return useQuery({
    queryKey: [KEY, "detail", id],
    queryFn: () => AxleTemplatesService.getById(id!),
    enabled: !!id,
  });
}

export function useCreateAxleTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateAxleTemplateDto) => AxleTemplatesService.create(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useUpdateAxleTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpdateAxleTemplateDto }) =>
      AxleTemplatesService.update(id, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useDuplicateAxleTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => AxleTemplatesService.duplicate(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useDeleteAxleTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => AxleTemplatesService.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useApplyAxleTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      templateId: number;
      equipmentId: number;
      replaceExisting?: boolean;
    }) =>
      AxleTemplatesService.applyToEquipment(
        args.templateId,
        args.equipmentId,
        args.replaceExisting
      ),
    onSuccess: (_, { equipmentId }) => {
      invalidateEquipmentAxleQueries(qc, equipmentId);
      qc.invalidateQueries({ queryKey: [KEY] });
    },
  });
}
