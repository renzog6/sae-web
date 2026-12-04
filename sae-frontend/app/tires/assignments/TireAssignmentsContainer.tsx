//filepath: sae-frontend/app/tires/assignments/TireAssignmentsContainer.tsx
"use client";

import { useState, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";

import type { Equipment } from "@/lib/types/domain/equipment";
import type { TirePositionConfig } from "@/lib/types/domain/tire";
import type { EquipmentAxle } from "@/lib/types/domain/equipment";

import { useEquipments, useEquipmentAxles } from "@/lib/hooks/useEquipments";
import { useTirePositions, useTireAssignments } from "@/lib/hooks/useTires";

import { TireActionsPanel } from "@/components/tire/tire-actions-panel";
import {
  ChassisAxleDiagram,
  chassisFromEquipment,
  type ChassisSlot,
  type ChassisSlotState,
} from "@/components/tire/chassis-axle-diagram";
import { EquipmentInfoCard } from "@/components/equipment/equipment-info-card";
import { EquipmentSelectorDialog } from "@/components/equipment/equipment-selector-dialog";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export function TireAssignmentsContainer() {
  // UI state
  // Preselección desde ?equipmentId= (p. ej. viniendo del configurador de ejes)
  const searchParams = useSearchParams();
  const initialEquipmentId = Number(searchParams?.get("equipmentId")) || null;
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<number | null>(
    initialEquipmentId
  );
  const [selectedPosition, setSelectedPosition] =
    useState<TirePositionConfig | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  // Data fetching (hooks existentes)
  const { useGetAll: useEquipmentList } = useEquipments();
  const {
    data: equipmentsData,
    isLoading: isLoadingEquipments,
    isError: isErrorEquipments,
  } = useEquipmentList({
    page: 1,
    limit: 0, // 0 = todos (el selector filtra localmente)
    status: "ACTIVE",
  });

  // Normalizamos el payload para manejar ambos shapes (array o {data:[]})
  const equipments: Equipment[] = useMemo(() => {
    if (!equipmentsData) return [];
    return Array.isArray(equipmentsData)
      ? equipmentsData
      : (equipmentsData as any).data ?? [];
  }, [equipmentsData]);

  const { useGetAll: useGetAxles } = useEquipmentAxles();
  const { data: axlesData, isLoading: isLoadingAxles } = useGetAxles(
    selectedEquipmentId ? { equipmentId: selectedEquipmentId } : {}
  );

  const axles: EquipmentAxle[] = useMemo(() => {
    if (!axlesData) return [];
    return Array.isArray(axlesData) ? axlesData : (axlesData as any).data ?? [];
  }, [axlesData]);

  const { useGetByEquipment } = useTirePositions();
  const { data: positionsData, isLoading: isLoadingPositions } =
    useGetByEquipment(selectedEquipmentId || 0);

  const positions: TirePositionConfig[] = useMemo(() => {
    if (!positionsData) return [];
    return Array.isArray(positionsData)
      ? positionsData
      : (positionsData as any).data ?? [];
  }, [positionsData]);

  // Fetch current assignments for the selected equipment (only when equipment is selected)
  const { useGetOpenByEquipment } = useTireAssignments();
  const {
    data: assignmentsData,
    isLoading: isLoadingAssignments,
    refetch: refetchAssignments,
  } = useGetOpenByEquipment(selectedEquipmentId || 0);

  const assignments = useMemo(() => {
    if (!assignmentsData) return [];
    return Array.isArray(assignmentsData)
      ? assignmentsData
      : (assignmentsData as any).data ?? [];
  }, [assignmentsData]);

  const chassisAxles = useMemo(
    () => chassisFromEquipment(axles, positions),
    [axles, positions]
  );

  const assignmentByPosition = useMemo(() => {
    const map = new Map<number, any>();
    for (const a of assignments) map.set(a.positionConfigId, a);
    return map;
  }, [assignments]);

  const getSlotState = useCallback(
    (slot: ChassisSlot): ChassisSlotState | undefined => {
      const assignment = assignmentByPosition.get(Number(slot.id));
      if (!assignment) return { mounted: false };
      const tire = assignment.tire;
      const model = tire?.model;
      return {
        mounted: true,
        label: tire?.serialNumber,
        details: [
          `Serie ${tire?.serialNumber ?? "-"}`,
          [model?.brand?.name, model?.name].filter(Boolean).join(" ") ||
            undefined,
          model?.size?.mainCode ? `Medida ${model.size.mainCode}` : undefined,
          tire?.totalKm != null
            ? `${Number(tire.totalKm).toLocaleString("es-AR")} km acumulados`
            : undefined,
          tire?.recapCount ? `Recapados: ${tire.recapCount}` : undefined,
        ].filter(Boolean) as string[],
      };
    },
    [assignmentByPosition]
  );

  // selectedEquipment memoizado para evitar find en cada render
  const selectedEquipment = useMemo(
    () => equipments.find((e) => e.id === selectedEquipmentId) ?? null,
    [equipments, selectedEquipmentId]
  );

  // Callbacks
  const onSelectEquipment = useCallback((id: number | null) => {
    setSelectedEquipmentId(id);
    setSelectedPosition(null); // reset position when equipment changes
  }, []);

  const onSelectPosition = useCallback((pos: TirePositionConfig | null) => {
    setSelectedPosition(pos);
  }, []);

  const onRefreshDiagram = useCallback(() => {
    refetchAssignments();
  }, [refetchAssignments]);

  // Loading UX: skeletons / empty states
  if (isLoadingEquipments) {
    return (
      <div className="w-full p-6 mx-auto max-w-7xl">
        <div className="space-y-4">
          <Skeleton className="w-1/3 h-12" />
          <Skeleton className="w-full h-80" />
        </div>
      </div>
    );
  }

  if (isErrorEquipments) {
    return (
      <div className="w-full p-6 mx-auto max-w-7xl">
        <div className="p-4 text-red-700 rounded-md bg-destructive/10">
          Error cargando equipos. Reintenta o contacta al administrador.
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-6 mx-auto space-y-6 max-w-7xl">
      {/* Main layout */}
      {selectedEquipment ? (
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-3">
            <EquipmentInfoCard
              selectedEquipment={selectedEquipment}
              axles={axles}
              positions={positions}
              equipments={equipments}
              selectedEquipmentId={selectedEquipmentId}
              setSelectedEquipmentId={onSelectEquipment}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
            />
          </div>

          <div className="col-span-6">
            <ChassisAxleDiagram
              axles={chassisAxles}
              mode="operational"
              selectedSlotId={selectedPosition?.id ?? null}
              onSelectSlot={(id) =>
                onSelectPosition(
                  positions.find((p) => p.id === Number(id)) ?? null
                )
              }
              getSlotState={getSlotState}
              isLoading={
                isLoadingAxles || isLoadingPositions || isLoadingAssignments
              }
              emptyMessage="No hay ejes configurados para este equipo"
            />
          </div>

          <div className="col-span-3">
            <TireActionsPanel
              selectedPosition={selectedPosition}
              selectedEquipment={selectedEquipment}
              onRefreshDiagram={onRefreshDiagram}
            />
          </div>
        </div>
      ) : (
        <div className="py-12 text-center border rounded-md text-muted-foreground">
          <p className="mb-4">
            Selecciona un equipo para visualizar su configuración de ejes
          </p>
          <EquipmentSelectorDialog
            equipments={equipments}
            selectedEquipmentId={selectedEquipmentId}
            setSelectedEquipmentId={onSelectEquipment}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
          >
            <Button variant="outline">
              <Search className="w-4 h-4 mr-2" />
              Seleccionar Equipo
            </Button>
          </EquipmentSelectorDialog>
        </div>
      )}
    </div>
  );
}
