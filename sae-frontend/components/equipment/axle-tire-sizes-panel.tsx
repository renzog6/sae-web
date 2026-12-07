// filepath: sae-frontend/components/equipment/axle-tire-sizes-panel.tsx
"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Copy, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox-simple";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toaster";
import { axleTypeLabels } from "@/lib/constants/tire.constants";
import { axleShortLabel, isSpareAxle } from "@/lib/utils/axle-layout";
import { useEquipments } from "@/lib/hooks/useEquipments";
import {
  useCopyAxleTireSizes,
  useSetAxleTireSizes,
  useTireSizeOptions,
} from "@/lib/hooks/useAxleTireSizes";
import type { Equipment, EquipmentAxle } from "@/lib/types/domain/equipment";
import type { AxleType } from "@/lib/types/shared/enums";

const NONE = "none";

const SKIP_REASONS: Record<string, string> = {
  "missing in source": "no existe en el equipo origen",
  "axle type or wheels differ": "distinto tipo de eje o cantidad de ruedas",
  "no size in source": "sin medida en el equipo origen",
};

interface Props {
  equipment?: Equipment | null;
  axles: EquipmentAxle[];
  isAdmin: boolean;
}

/**
 * Medida de neumático por eje: define qué stock se ofrece al asignar
 * neumáticos en cada posición del equipo.
 */
export function AxleTireSizesPanel({ equipment, axles, isAdmin }: Props) {
  const { toast } = useToast();
  const equipmentId = equipment?.id ?? 0;

  const { data: sizes = [] } = useTireSizeOptions();
  const setSizes = useSetAxleTireSizes(equipmentId);
  const copySizes = useCopyAxleTireSizes(equipmentId);

  const sortedAxles = useMemo(
    () => [...axles].sort((a, b) => a.order - b.order),
    [axles]
  );

  // Borrador local: axleId → tireSizeId (null = sin definir)
  const [draft, setDraft] = useState<Record<number, number | null>>({});
  useEffect(() => {
    setDraft(
      Object.fromEntries(sortedAxles.map((a) => [a.id, a.tireSizeId ?? null]))
    );
  }, [sortedAxles]);

  const changed = sortedAxles.filter(
    (a) => (draft[a.id] ?? null) !== (a.tireSizeId ?? null)
  );

  // Equipos origen para copiar: primero los del mismo modelo
  const [sourceId, setSourceId] = useState("");
  const { useGetAll } = useEquipments();
  const { data: equipmentData } = useGetAll({ limit: 0 });
  const sourceOptions = useMemo(() => {
    const list: Equipment[] = (equipmentData as any)?.data ?? [];
    const modelId = equipment?.modelId;
    return list
      .filter((e) => e.id !== equipmentId)
      .sort((a, b) => {
        const sa = modelId && a.modelId === modelId ? 0 : 1;
        const sb = modelId && b.modelId === modelId ? 0 : 1;
        return sa - sb || (a.name ?? "").localeCompare(b.name ?? "");
      })
      .map((e) => ({
        value: String(e.id),
        label: [
          e.name,
          e.licensePlate,
          e.model?.name,
          modelId && e.modelId === modelId ? "mismo modelo" : null,
        ]
          .filter(Boolean)
          .join(" · "),
      }));
  }, [equipmentData, equipment?.modelId, equipmentId]);

  const save = async () => {
    try {
      await setSizes.mutateAsync({
        axles: changed.map((a) => ({
          axleId: a.id,
          tireSizeId: draft[a.id] ?? null,
        })),
      });
      toast({ title: "Medidas guardadas", variant: "success" });
    } catch (error) {
      toast({
        title: "No se pudieron guardar las medidas",
        description: error instanceof Error ? error.message : undefined,
        variant: "error",
      });
    }
  };

  const copy = async () => {
    if (!sourceId) return;
    try {
      const res = await copySizes.mutateAsync(Number(sourceId));
      const skipped = res.skipped
        .map((s) => `Eje ${s.order}: ${SKIP_REASONS[s.reason] ?? s.reason}`)
        .join(" · ");
      toast({
        title: res.copied.length
          ? `Medidas copiadas en ${res.copied.length} eje(s)`
          : "No se copió ninguna medida",
        description: skipped || undefined,
        variant: res.copied.length ? "success" : "warning",
      });
      setSourceId("");
    } catch (error) {
      toast({
        title: "No se pudieron copiar las medidas",
        description: error instanceof Error ? error.message : undefined,
        variant: "error",
      });
    }
  };

  if (!sortedAxles.length) return null;

  const missing = sortedAxles.filter(
    (a) => a.tireSizeId == null && !isSpareAxle(a.axleType)
  ).length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Ruler className="h-4 w-4 text-emerald-600" />
          Medidas de neumáticos
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Al asignar neumáticos se ofrece sólo el stock de la medida del eje.
          {missing > 0 &&
            ` ${missing} eje(s) sin medida: se mostrará todo el stock.`}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {sortedAxles.map((axle) => (
            <div
              key={axle.id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <span className="text-sm">
                <span className="font-medium">{axleShortLabel(axle)}</span>{" "}
                <span className="text-muted-foreground">
                  {isSpareAxle(axle.axleType)
                    ? `· ${axle.wheelCount} posición(es)`
                    : `· ${axleTypeLabels[axle.axleType as AxleType] ?? axle.axleType} · ${axle.wheelCount} ruedas`}
                </span>
              </span>
              <Select
                value={draft[axle.id] != null ? String(draft[axle.id]) : NONE}
                onValueChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    [axle.id]: v === NONE ? null : Number(v),
                  }))
                }
                disabled={!isAdmin}
              >
                <SelectTrigger
                  className="h-8 w-44 font-mono text-xs"
                  aria-label={`Medida: ${axleShortLabel(axle)}`}
                >
                  <SelectValue placeholder="Sin definir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {sizes.map((s) => (
                    <SelectItem
                      key={s.id}
                      value={String(s.id)}
                      className="font-mono text-xs"
                    >
                      {s.mainCode}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>

        {isAdmin && (
          <>
            <div className="flex justify-end gap-2">
              {changed.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setDraft(
                      Object.fromEntries(
                        sortedAxles.map((a) => [a.id, a.tireSizeId ?? null])
                      )
                    )
                  }
                >
                  Descartar
                </Button>
              )}
              <Button
                size="sm"
                onClick={save}
                disabled={!changed.length || setSizes.isPending}
              >
                {setSizes.isPending ? "Guardando…" : "Guardar medidas"}
              </Button>
            </div>

            <div className="space-y-2 border-t pt-3">
              <p className="text-xs font-medium text-gray-700">
                Copiar de otro equipo
              </p>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Combobox
                    options={sourceOptions}
                    value={sourceId}
                    onValueChange={setSourceId}
                    placeholder="Elegir equipo…"
                    searchPlaceholder="Buscar equipo…"
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9"
                  onClick={copy}
                  disabled={!sourceId || copySizes.isPending}
                >
                  <Copy className="mr-1 h-3.5 w-3.5" />
                  Copiar
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Se copian los ejes con el mismo orden, tipo y cantidad de ruedas.
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
