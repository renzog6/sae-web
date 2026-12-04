// filepath: sae-frontend/components/equipment/spare-tires-panel.tsx
"use client";

import React, { useMemo } from "react";
import { LifeBuoy, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toaster";
import {
  useAddSpareAxle,
  useRemoveSpareAxle,
} from "@/lib/hooks/useAxleTireSizes";
import { isSpareAxle } from "@/lib/utils/axle-layout";
import type { EquipmentAxle } from "@/lib/types/domain/equipment";

interface Props {
  equipmentId: number;
  axles: EquipmentAxle[];
  isAdmin: boolean;
}

/**
 * Auxilios del equipo: un eje SPARE con 1 o 2 posiciones (A1, A2). Se montan
 * y rotan como cualquier rueda, pero no se numeran ni suman km.
 */
export function SpareTiresPanel({ equipmentId, axles, isAdmin }: Props) {
  const { toast } = useToast();
  const addSpare = useAddSpareAxle(equipmentId);
  const removeSpare = useRemoveSpareAxle(equipmentId);

  const spare = axles.find((a) => isSpareAxle(a.axleType));
  const wheelAxles = axles.filter((a) => !isSpareAxle(a.axleType));

  // Medida sugerida: la de los ejes, si todos usan la misma
  const suggestedSize = useMemo(() => {
    const ids = new Set(wheelAxles.map((a) => a.tireSizeId ?? null));
    if (ids.size !== 1) return null;
    const axle = wheelAxles[0];
    return axle?.tireSizeId != null ? (axle.tireSize ?? null) : null;
  }, [wheelAxles]);

  if (!wheelAxles.length && !spare) return null;

  const add = async (count: 1 | 2) => {
    const order = Math.max(0, ...axles.map((a) => a.order)) + 1;
    try {
      await addSpare.mutateAsync({
        count,
        order,
        tireSizeId: suggestedSize?.id ?? null,
      });
      toast({
        title: count === 1 ? "Auxilio agregado" : "Auxilios agregados",
        description: suggestedSize
          ? `Medida ${suggestedSize.mainCode}, la misma de los ejes.`
          : "Definí su medida en «Medidas de neumáticos».",
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "No se pudo agregar el auxilio",
        description: error instanceof Error ? error.message : undefined,
        variant: "error",
      });
    }
  };

  const remove = async () => {
    try {
      await removeSpare.mutateAsync();
      toast({ title: "Auxilio quitado", variant: "success" });
    } catch (error) {
      toast({
        title: "No se pudo quitar el auxilio",
        description:
          error instanceof Error && /history|historial/i.test(error.message)
            ? "Ya tuvo neumáticos asignados: su historial se conserva."
            : error instanceof Error
              ? error.message
              : undefined,
        variant: "error",
      });
    }
  };

  const busy = addSpare.isPending || removeSpare.isPending;
  const count = spare?.tirePositions?.length ?? spare?.wheelCount ?? 0;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <LifeBuoy className="h-4 w-4 text-emerald-600" />
          Auxilios
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Se montan y rotan como cualquier rueda, pero no se numeran con las
          ruedas ni suman km mientras están de auxilio.
        </p>
      </CardHeader>
      <CardContent>
        {spare ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">
              <span className="font-medium">
                {count === 1 ? "1 auxilio" : `${count} auxilios`}
              </span>
              {spare.tireSize && (
                <span className="ml-1 font-mono text-xs text-muted-foreground">
                  · {spare.tireSize.mainCode}
                </span>
              )}
            </span>
            {isAdmin && (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={remove}
                disabled={busy}
                aria-label="Quitar auxilio"
                title="Sólo si nunca tuvo neumáticos asignados"
              >
                <Trash2 className="mr-1 h-3.5 w-3.5" />
                Quitar
              </Button>
            )}
          </div>
        ) : isAdmin ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => add(1)}
              disabled={busy}
            >
              Agregar 1 auxilio
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => add(2)}
              disabled={busy}
            >
              Agregar 2 auxilios
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Este equipo no tiene auxilios configurados.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
