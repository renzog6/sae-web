//filepath: sae-frontend/app/tires/assignments/TireAssignmentsContainer.tsx
"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  CircleDot,
  LifeBuoy,
  ListTree,
  Ruler,
  Settings2,
  Truck,
} from "lucide-react";

import type { TirePositionConfig } from "@/lib/types/domain/tire";
import type { EquipmentAxle } from "@/lib/types/domain/equipment";

import { useEquipmentAxles } from "@/lib/hooks/useEquipments";
import { useTirePositions, useTireAssignments } from "@/lib/hooks/useTires";
import {
  EQUIPMENT_TIRE_SUMMARY_KEY,
  useEquipmentTireSummary,
} from "@/lib/hooks/useAxleTireSizes";

import { TireActionsPanel } from "@/components/tire/tire-actions-panel";
import { EquipmentFleetSidebar } from "@/components/tire/equipment-fleet-sidebar";
import {
  ChassisAxleDiagram,
  chassisFromEquipment,
  type ChassisSlot,
  type ChassisSlotState,
} from "@/components/tire/chassis-axle-diagram";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { axleShortLabel, isSpareAxle } from "@/lib/utils/axle-layout";

const COLLAPSED_KEY = "sae.tireAssignments.sidebarCollapsed";

function asList<T>(data: unknown): T[] {
  if (!data) return [];
  return Array.isArray(data) ? data : ((data as any).data ?? []);
}

export function TireAssignmentsContainer() {
  const queryClient = useQueryClient();

  // Preselección desde ?equipmentId= (enlace compartido o configurador de ejes)
  const searchParams = useSearchParams();
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<number | null>(
    () => Number(searchParams?.get("equipmentId")) || null
  );
  const [selectedPosition, setSelectedPosition] =
    useState<TirePositionConfig | null>(null);

  // Columna lateral: preferencia de ocultarla guardada en el navegador
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
  }, []);
  const onCollapsedChange = useCallback((value: boolean) => {
    setCollapsed(value);
    localStorage.setItem(COLLAPSED_KEY, value ? "1" : "0");
  }, []);

  const [includeWithoutAxles, setIncludeWithoutAxles] = useState(false);
  const {
    data: fleet = [],
    isLoading: isLoadingFleet,
    isError: isErrorFleet,
  } = useEquipmentTireSummary(includeWithoutAxles);

  // Datos del equipo elegido
  const { useGetAll: useGetAxles } = useEquipmentAxles();
  const { data: axlesData, isLoading: isLoadingAxles } = useGetAxles(
    selectedEquipmentId ? { equipmentId: selectedEquipmentId } : {}
  );
  const axles = useMemo(
    () =>
      selectedEquipmentId
        ? [...asList<EquipmentAxle>(axlesData)].sort((a, b) => a.order - b.order)
        : [],
    [axlesData, selectedEquipmentId]
  );

  const { useGetByEquipment } = useTirePositions();
  const { data: positionsData, isLoading: isLoadingPositions } =
    useGetByEquipment(selectedEquipmentId || 0);
  const positions = useMemo(
    () => asList<TirePositionConfig>(positionsData),
    [positionsData]
  );

  const { useGetOpenByEquipment } = useTireAssignments();
  const {
    data: assignmentsData,
    isLoading: isLoadingAssignments,
    refetch: refetchAssignments,
  } = useGetOpenByEquipment(selectedEquipmentId || 0);
  const assignments = useMemo(
    () => asList<any>(assignmentsData),
    [assignmentsData]
  );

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

  const selectedEquipment = useMemo(
    () => fleet.find((e) => e.id === selectedEquipmentId) ?? null,
    [fleet, selectedEquipmentId]
  );

  const onSelectEquipment = useCallback((id: number) => {
    setSelectedEquipmentId(id);
    setSelectedPosition(null);
    // URL compartible sin recargar la página ni llenar el historial
    const url = new URL(window.location.href);
    url.searchParams.set("equipmentId", String(id));
    window.history.replaceState(null, "", url);
  }, []);

  const onRefreshDiagram = useCallback(() => {
    refetchAssignments();
    queryClient.invalidateQueries({ queryKey: EQUIPMENT_TIRE_SUMMARY_KEY });
  }, [refetchAssignments, queryClient]);

  const isLoadingDetail =
    isLoadingAxles || isLoadingPositions || isLoadingAssignments;
  // Ruedas y auxilios por separado: un auxilio vacío no deja "libre" el equipo
  const spareAxleIds = new Set(
    axles.filter((a) => isSpareAxle(a.axleType)).map((a) => a.id)
  );
  const isSparePos = (p?: TirePositionConfig) =>
    !!p && spareAxleIds.has(p.axleId);
  const positionById = new Map(positions.map((p) => [p.id, p]));
  const totalPositions = positions.filter((p) => !isSparePos(p)).length;
  const totalSpares = positions.length - totalPositions;
  const mountedSpares = assignments.filter((a) =>
    isSparePos(positionById.get(a.positionConfigId))
  ).length;
  const mounted = assignments.length - mountedSpares;
  const missingSizes = axles.filter(
    (a) => a.tireSizeId == null && !isSpareAxle(a.axleType)
  ).length;

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
      <EquipmentFleetSidebar
        items={fleet}
        isLoading={isLoadingFleet}
        isError={isErrorFleet}
        selectedId={selectedEquipmentId}
        onSelect={onSelectEquipment}
        includeWithoutAxles={includeWithoutAxles}
        onIncludeWithoutAxlesChange={setIncludeWithoutAxles}
        collapsed={collapsed}
        onCollapsedChange={onCollapsedChange}
      />

      <section className="min-w-0 flex-1 space-y-4">
        {!selectedEquipmentId ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-16 text-center text-muted-foreground">
            <Truck className="h-8 w-8 opacity-40" />
            <p className="font-medium text-foreground">Elegí un equipo</p>
            <p className="max-w-sm text-sm">
              Seleccioná un equipo de la lista para ver su chasis y montar,
              rotar o desmontar neumáticos. Con ↑/↓ recorrés la lista.
            </p>
          </div>
        ) : (
          <>
            {/* Encabezado del equipo */}
            <div className="rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-baseline gap-x-2 text-xl font-semibold">
                    {selectedEquipment?.name ?? `Equipo ${selectedEquipmentId}`}
                    {selectedEquipment?.licensePlate && (
                      <span className="font-mono text-sm font-normal text-muted-foreground">
                        {selectedEquipment.licensePlate}
                      </span>
                    )}
                  </h2>
                  {selectedEquipment && (
                    <p className="text-sm text-muted-foreground">
                      {[
                        selectedEquipment.type?.name,
                        [
                          selectedEquipment.model?.brand?.name,
                          selectedEquipment.model?.name,
                        ]
                          .filter(Boolean)
                          .join(" "),
                        selectedEquipment.year,
                        selectedEquipment.internalCode &&
                          `Cód. ${selectedEquipment.internalCode}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/equipments/${selectedEquipmentId}/axle-configurator`}
                    >
                      <Settings2 className="mr-1.5 h-3.5 w-3.5" />
                      Configurar ejes
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/equipments/${selectedEquipmentId}/tires`}>
                      <ListTree className="mr-1.5 h-3.5 w-3.5" />
                      Ver neumáticos
                    </Link>
                  </Button>
                </div>
              </div>

              {!isLoadingDetail && axles.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3 text-sm">
                  <span className="flex items-center gap-1.5">
                    <CircleDot className="h-4 w-4 text-muted-foreground" />
                    <span className="tabular-nums">
                      <strong>{mounted}</strong>/{totalPositions}
                    </span>
                    <span className="text-muted-foreground">
                      {mounted >= totalPositions
                        ? "posiciones completas"
                        : `· ${totalPositions - mounted} libre(s)`}
                    </span>
                  </span>
                  {totalSpares > 0 && (
                    <span
                      className={cn(
                        "flex items-center gap-1.5",
                        mountedSpares < totalSpares && "text-amber-700"
                      )}
                    >
                      <LifeBuoy className="h-4 w-4" />
                      Auxilio{" "}
                      <span className="tabular-nums">
                        {mountedSpares}/{totalSpares}
                      </span>
                    </span>
                  )}
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Ruler
                      className={cn(
                        "h-4 w-4",
                        missingSizes ? "text-amber-600" : "text-muted-foreground"
                      )}
                    />
                    {axles.map((a) => (
                      <span
                        key={a.id}
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-xs",
                          a.tireSize
                            ? "font-mono"
                            : "border-amber-300 bg-amber-50 text-amber-800"
                        )}
                        title={
                          a.tireSize
                            ? `${axleShortLabel(a)}: ${a.tireSize.mainCode}`
                            : `${axleShortLabel(a)} sin medida: se ofrece todo el stock`
                        }
                      >
                        {isSpareAxle(a.axleType) ? "Aux" : `E${a.order}`}{" "}
                        {a.tireSize?.mainCode ?? "sin medida"}
                      </span>
                    ))}
                  </span>
                </div>
              )}
            </div>

            {/* Chasis y acciones */}
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <ChassisAxleDiagram
                axles={chassisAxles}
                mode="operational"
                selectedSlotId={selectedPosition?.id ?? null}
                onSelectSlot={(id) =>
                  setSelectedPosition(
                    positions.find((p) => p.id === Number(id)) ?? null
                  )
                }
                getSlotState={getSlotState}
                isLoading={isLoadingDetail}
                emptyMessage="Este equipo no tiene ejes configurados. Usá «Configurar ejes» para definirlos."
              />
              <TireActionsPanel
                selectedPosition={selectedPosition}
                selectedEquipment={
                  selectedEquipment ?? {
                    id: selectedEquipmentId,
                    name: `Equipo ${selectedEquipmentId}`,
                  }
                }
                onRefreshDiagram={onRefreshDiagram}
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
