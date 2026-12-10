// filepath: sae-frontend/app/equipments/[id]/tires/page.tsx
"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowRight, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ChassisAxleDiagram,
  chassisFromEquipment,
  type ChassisSlot,
  type ChassisSlotState,
} from "@/components/tire/chassis-axle-diagram";
import { useEquipmentAxles } from "@/lib/hooks/useEquipments";
import { useTireAssignments, useTirePositions } from "@/lib/hooks/useTires";
import { axleShortLabel, slotShortLabel } from "@/lib/utils/axle-layout";
import { formatDate } from "@/lib/utils/date";
import { formatKm } from "@/lib/utils/format";
import type { EquipmentAxle } from "@/lib/types/domain/equipment";
import type {
  TireAssignment,
  TirePositionConfig,
} from "@/lib/types/domain/tire";

/** Las respuestas llegan como `T[]` o `{ data: T[] }` según el endpoint. */
function asList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  const inner = (data as { data?: unknown } | null | undefined)?.data;
  return Array.isArray(inner) ? (inner as T[]) : [];
}

export default function EquipmentTiresPage() {
  const params = useParams<{ id: string }>();
  const equipmentId = Number(params?.id);

  const { useGetAll: useGetAxles } = useEquipmentAxles();
  const axlesQuery = useGetAxles({ equipmentId });
  const { useGetByEquipment: usePositions } = useTirePositions();
  const positionsQuery = usePositions(equipmentId);
  const { useGetOpenByEquipment } = useTireAssignments();
  const assignmentsQuery = useGetOpenByEquipment(equipmentId);

  const axles = useMemo(
    () => asList<EquipmentAxle>(axlesQuery.data),
    [axlesQuery.data]
  );
  const positions = useMemo(
    () => asList<TirePositionConfig>(positionsQuery.data),
    [positionsQuery.data]
  );
  const chassis = useMemo(
    () => chassisFromEquipment(axles, positions),
    [axles, positions]
  );

  const byPosition = useMemo(() => {
    const map = new Map<number, TireAssignment>();
    for (const a of asList<TireAssignment>(assignmentsQuery.data))
      map.set(a.positionConfigId, a);
    return map;
  }, [assignmentsQuery.data]);

  const getSlotState = useCallback(
    (slot: ChassisSlot): ChassisSlotState => {
      const assignment = byPosition.get(Number(slot.id));
      if (!assignment) return { mounted: false };
      const model = assignment.tire?.model;
      return {
        mounted: true,
        label: assignment.tire?.serialNumber,
        details: [
          `Serie ${assignment.tire?.serialNumber ?? "—"}`,
          [model?.brand?.name, model?.name].filter(Boolean).join(" ") ||
            undefined,
          model?.size?.mainCode ? `Medida ${model.size.mainCode}` : undefined,
          `Montado el ${formatDate(assignment.startDate)}`,
        ].filter(Boolean) as string[],
      };
    },
    [byPosition]
  );

  const rows = chassis.flatMap((axle) =>
    axle.slots.map((slot) => ({ axle, slot, assignment: byPosition.get(Number(slot.id)) }))
  );
  const mounted = rows.filter((r) => r.assignment).length;

  const isLoading =
    axlesQuery.isLoading || positionsQuery.isLoading || assignmentsQuery.isLoading;
  const isError =
    axlesQuery.isError || positionsQuery.isError || assignmentsQuery.isError;
  const manageHref = `/tires/assignments?equipmentId=${equipmentId}`;

  if (isError) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          No se pudieron cargar los neumáticos del equipo.{" "}
          <button
            type="button"
            className="font-medium text-foreground underline underline-offset-4"
            onClick={() => {
              void axlesQuery.refetch();
              void positionsQuery.refetch();
              void assignmentsQuery.refetch();
            }}
          >
            Reintentar
          </button>
        </CardContent>
      </Card>
    );
  }

  if (!isLoading && rows.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <CircleDot className="size-10 text-muted-foreground" aria-hidden />
          <p className="font-medium">El equipo no tiene ejes configurados</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Configurá los ejes para poder montar neumáticos.
          </p>
          <Button asChild variant="outline" className="mt-2">
            <Link href={`/equipments/${equipmentId}/axle-configurator`}>
              Configurar ejes
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,22rem)_1fr]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Disposición</CardTitle>
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? "Cargando…"
              : `${mounted} de ${rows.length} posiciones con neumático`}
          </p>
        </CardHeader>
        <CardContent>
          <ChassisAxleDiagram
            axles={chassis}
            mode="operational"
            getSlotState={getSlotState}
            isLoading={isLoading}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Neumáticos montados</CardTitle>
          <Button asChild size="sm">
            <Link href={manageHref}>
              Montar o desmontar
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Posición</TableHead>
                  <TableHead>Neumático</TableHead>
                  <TableHead>Marca y modelo</TableHead>
                  <TableHead>Medida</TableHead>
                  <TableHead>Montado</TableHead>
                  <TableHead className="text-right">Km acumulados</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ axle, slot, assignment }) => {
                  const tire = assignment?.tire;
                  const size = tire?.model?.size?.mainCode;
                  const sizeMismatch =
                    !!size && !!axle.tireSize && size !== axle.tireSize;
                  return (
                    <TableRow key={slot.id}>
                      <TableCell className="whitespace-nowrap">
                        <span className="font-medium">
                          {slotShortLabel(slot)}
                        </span>{" "}
                        <span className="text-muted-foreground">
                          · {axleShortLabel(axle)}
                        </span>
                      </TableCell>
                      {tire ? (
                        <>
                          <TableCell>
                            <Link
                              href={`/tires/${tire.id}`}
                              className="font-mono font-medium underline-offset-4 hover:underline"
                            >
                              {tire.serialNumber}
                            </Link>
                          </TableCell>
                          <TableCell>
                            {[tire.model?.brand?.name, tire.model?.name]
                              .filter(Boolean)
                              .join(" ") || "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {size ?? "—"}
                            {sizeMismatch && (
                              <span
                                className="ml-1 inline-flex items-center text-amber-600 dark:text-amber-400"
                                title={`El eje usa ${axle.tireSize}`}
                              >
                                <AlertTriangle className="size-3.5" aria-hidden />
                                <span className="sr-only">
                                  Distinta a la del eje ({axle.tireSize})
                                </span>
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {formatDate(assignment.startDate)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatKm(tire.totalKm)}
                          </TableCell>
                        </>
                      ) : (
                        <TableCell
                          colSpan={5}
                          className="text-muted-foreground"
                        >
                          Sin neumático
                          {axle.tireSize ? ` · usa ${axle.tireSize}` : ""}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
