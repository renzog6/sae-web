// filepath: sae-frontend/lib/hooks/useEquipmentTransactions.ts

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { EquipmentTransactionsService } from "@/lib/api/equipments";
import type {
  CreateEquipmentTransactionDto,
  EquipmentTransactionQueryDto,
  UpdateEquipmentTransactionDto,
} from "@/lib/types";

const equipmentTransactionsService = new EquipmentTransactionsService();

export function useEquipmentTransactions(query?: EquipmentTransactionQueryDto) {
  return useQuery({
    queryKey: ["equipment-transactions", query],
    queryFn: () => equipmentTransactionsService.findAll(query),
  });
}

export function useEquipmentTransactionsByEquipment(equipmentId: number) {
  return useQuery({
    queryKey: ["equipment-transactions", "by-equipment", equipmentId],
    queryFn: () => equipmentTransactionsService.findByEquipment(equipmentId),
    enabled: !!equipmentId,
  });
}

export function useCreateEquipmentTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateEquipmentTransactionDto) =>
      equipmentTransactionsService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-transactions"] });
      // Una compra o venta cambia el estado del equipo.
      queryClient.invalidateQueries({ queryKey: ["equipments"] });
    },
  });
}

export function useEquipmentTransaction(id: number) {
  return useQuery({
    queryKey: ["equipment-transactions", "detail", id],
    queryFn: () => equipmentTransactionsService.getById(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useUpdateEquipmentTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateEquipmentTransactionDto }) =>
      equipmentTransactionsService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["equipment-transactions"] });
    },
  });
}

export function useDeleteEquipmentTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => equipmentTransactionsService.delete(id),
    onSuccess: (_data, id) => {
      // El detalle ya no existe: se quita para que no se vuelva a pedir (404).
      queryClient.removeQueries({ queryKey: ["equipment-transactions", "detail", id] });
      queryClient.invalidateQueries({ queryKey: ["equipment-transactions"] });
      // Borrar la operación le devuelve al equipo su estado anterior.
      queryClient.invalidateQueries({ queryKey: ["equipments"] });
    },
  });
}

export function useEquipmentTransactionSummary(equipmentId?: number) {
  return useQuery({
    queryKey: ["equipment-transactions", "summary", equipmentId],
    queryFn: () => equipmentTransactionsService.getSummary(equipmentId),
    enabled: !!equipmentId,
  });
}
