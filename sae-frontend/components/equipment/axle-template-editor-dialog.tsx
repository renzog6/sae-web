// filepath: sae-frontend/components/equipment/axle-template-editor-dialog.tsx
"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toaster";
import {
  ChassisAxleDiagram,
  type ChassisAxle,
} from "@/components/tire/chassis-axle-diagram";
import { EquipmentTypesService } from "@/lib/api/equipments";
import {
  useCreateAxleTemplate,
  useUpdateAxleTemplate,
} from "@/lib/hooks/useAxleTemplates";
import { axleTypeLabels } from "@/lib/constants/tire.constants";
import { useTireSizeOptions } from "@/lib/hooks/useAxleTireSizes";
import { AxleType } from "@/lib/types/shared/enums";
import { buildAxleSlots, isSpareAxle } from "@/lib/utils/axle-layout";
import type { EquipmentType } from "@/lib/types/domain/equipment";
import type {
  AxleTemplate,
  AxleTemplateAxleInput,
} from "@/lib/types/domain/axle-template";

/** Las claves de posición del sistema cubren hasta 4 ejes (E1..E4). */
const MAX_AXLES = 4;
const NO_TYPE = "none";
const NO_SIZE = "none";

interface AxleRow {
  axleType: AxleType;
  /** 2 simples o 4 duales; en el eje de auxilios, 1 o 2 */
  wheels: 1 | 2 | 4;
  description: string;
  /** id de TireSize como string, o NO_SIZE */
  tireSizeId: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Plantilla a editar; sin ella se crea una nueva */
  template?: AxleTemplate | null;
}

const defaultRows = (): AxleRow[] => [
  {
    axleType: AxleType.FRONT,
    wheels: 2,
    description: "Delantero direccional",
    tireSizeId: NO_SIZE,
  },
  {
    axleType: AxleType.DRIVE,
    wheels: 4,
    description: "Motriz dual",
    tireSizeId: NO_SIZE,
  },
];

/**
 * Estructura del formulario → payload (posiciones en orden físico). El eje de
 * auxilios va siempre al final y no consume número de eje.
 */
function toAxlesInput(rows: AxleRow[]): AxleTemplateAxleInput[] {
  const ordered = [
    ...rows.filter((r) => !isSpareAxle(r.axleType)),
    ...rows.filter((r) => isSpareAxle(r.axleType)),
  ];
  return ordered.map((row, i) => ({
    axleType: row.axleType,
    description: row.description.trim() || undefined,
    tireSizeId: row.tireSizeId === NO_SIZE ? null : Number(row.tireSizeId),
    positions: buildAxleSlots(i + 1, row.axleType, row.wheels),
  }));
}

/** Número visible de cada fila: los ejes se numeran; el auxilio, no. */
function rowLabel(rows: AxleRow[], i: number) {
  if (isSpareAxle(rows[i].axleType)) return "Auxilio";
  return `Eje ${rows.slice(0, i + 1).filter((r) => !isSpareAxle(r.axleType)).length}`;
}

export const AxleTemplateEditorDialog: React.FC<Props> = ({
  open,
  onOpenChange,
  template,
}) => {
  const { toast } = useToast();
  const createMutation = useCreateAxleTemplate();
  const updateMutation = useUpdateAxleTemplate();
  const isEdit = !!template;

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [equipmentTypeId, setEquipmentTypeId] = useState<string>(NO_TYPE);
  const [rows, setRows] = useState<AxleRow[]>(defaultRows);
  const { data: tireSizes = [] } = useTireSizeOptions();

  const { data: typesRes } = useQuery({
    queryKey: ["equipmentTypes", "all"],
    queryFn: () => EquipmentTypesService.getAll({ limit: 0 } as any),
    enabled: open,
  });
  const equipmentTypes: EquipmentType[] = useMemo(
    () =>
      [...((typesRes as any)?.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    [typesRes]
  );

  useEffect(() => {
    if (!open) return;
    if (template) {
      setName(template.name);
      setCode(template.code ?? "");
      setDescription(template.description ?? "");
      setEquipmentTypeId(
        template.equipmentTypeId ? String(template.equipmentTypeId) : NO_TYPE
      );
      setRows(
        [...template.axles]
          .sort((a, b) => a.order - b.order)
          .map((a) => ({
            axleType: a.axleType,
            wheels: isSpareAxle(a.axleType)
              ? (Math.min(Math.max(a.positions.length, 1), 2) as 1 | 2)
              : a.positions.length >= 4
                ? 4
                : 2,
            description: a.description ?? "",
            tireSizeId: a.tireSizeId ? String(a.tireSizeId) : NO_SIZE,
          }))
      );
    } else {
      setName("");
      setCode("");
      setDescription("");
      setEquipmentTypeId(NO_TYPE);
      setRows(defaultRows());
    }
  }, [open, template]);

  const axlesInput = useMemo(() => toAxlesInput(rows), [rows]);

  const preview: ChassisAxle[] = useMemo(() => {
    let n = 0;
    return axlesInput.map((axle, i) => ({
      id: `p-${i}`,
      order: i + 1,
      axleType: axle.axleType,
      description: axle.description,
      tireSize:
        tireSizes.find((s) => s.id === axle.tireSizeId)?.mainCode ?? null,
      slots: axle.positions.map((p) => ({
        id: `p-${i}-${p.positionKey}`,
        positionKey: p.positionKey,
        positionNumber: isSpareAxle(axle.axleType) ? null : ++n,
        side: p.side,
        isDual: !!p.isDual,
      })),
    }));
  }, [axlesInput, tireSizes]);

  const wheelTotal = rows
    .filter((r) => !isSpareAxle(r.axleType))
    .reduce((acc, r) => acc + r.wheels, 0);
  const spareTotal = rows
    .filter((r) => isSpareAxle(r.axleType))
    .reduce((acc, r) => acc + r.wheels, 0);
  const hasSpareRow = spareTotal > 0;
  const codeValid = !code || /^[A-Z0-9_]+$/.test(code);
  const canSave = name.trim().length > 0 && rows.length > 0 && codeValid;
  const saving = createMutation.isPending || updateMutation.isPending;

  const updateRow = (i: number, patch: Partial<AxleRow>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const moveRow = (i: number, dir: -1 | 1) =>
    setRows((prev) => {
      const next = [...prev];
      const j = i + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const handleSave = async () => {
    const dto = {
      name: name.trim(),
      // En edición, vaciar el campo debe limpiarlo en el servidor (null / "")
      code: code || (isEdit ? null : undefined),
      description: description.trim() || (isEdit ? "" : undefined),
      equipmentTypeId:
        equipmentTypeId === NO_TYPE ? null : Number(equipmentTypeId),
      axles: axlesInput,
    };
    try {
      if (isEdit && template) {
        await updateMutation.mutateAsync({ id: template.id, dto });
      } else {
        await createMutation.mutateAsync(dto);
      }
      toast({
        title: isEdit ? "Plantilla actualizada" : "Plantilla creada",
        description: `${dto.name}: ${rows.length} ejes, ${wheelTotal} ruedas.`,
        variant: "success",
      });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "No se pudo guardar la plantilla",
        description:
          error instanceof Error ? error.message : "Intente nuevamente.",
        variant: "error",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Editar plantilla de ejes" : "Nueva plantilla de ejes"}
          </DialogTitle>
          <DialogDescription>
            Definí los ejes de adelante hacia atrás. Las posiciones y su
            numeración se generan automáticamente (izquierda → derecha).
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-[1fr_260px]">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tpl-name">Nombre *</Label>
                <Input
                  id="tpl-name"
                  value={name}
                  maxLength={100}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Camión 6x4 (10 ruedas)"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-code">Código</Label>
                <Input
                  id="tpl-code"
                  value={code}
                  maxLength={50}
                  onChange={(e) =>
                    setCode(e.target.value.toUpperCase().replace(/\s+/g, "_"))
                  }
                  placeholder="CAMION_6X4"
                  aria-invalid={!codeValid}
                  className="font-mono"
                />
                {!codeValid && (
                  <p className="text-xs text-red-600">
                    Sólo letras A-Z, números y guion bajo.
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Tipo de equipo sugerido</Label>
                <Select
                  value={equipmentTypeId}
                  onValueChange={setEquipmentTypeId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Ninguno" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_TYPE}>Ninguno</SelectItem>
                    {equipmentTypes.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tpl-desc">Descripción</Label>
                <Textarea
                  id="tpl-desc"
                  rows={2}
                  maxLength={191}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>
                  Ejes ({rows.length}/{MAX_AXLES}) · {wheelTotal} ruedas
                  {hasSpareRow &&
                    ` · ${spareTotal} auxilio${spareTotal > 1 ? "s" : ""}`}
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={rows.length >= MAX_AXLES}
                  onClick={() =>
                    setRows((prev) => [
                      ...prev,
                      {
                        axleType:
                          [...prev]
                            .reverse()
                            .find((r) => !isSpareAxle(r.axleType))?.axleType ??
                          AxleType.TRAILER,
                        wheels: 4,
                        description: "",
                        tireSizeId: NO_SIZE,
                      },
                    ])
                  }
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Agregar eje
                </Button>
              </div>

              <ul className="space-y-2">
                {rows.map((row, i) => (
                  <li
                    key={i}
                    className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2 rounded-lg border p-2 sm:grid-cols-[auto_1fr_1fr_1fr_auto]"
                  >
                    <span className="w-12 text-xs font-semibold text-gray-500">
                      {rowLabel(rows, i)}
                    </span>
                    <Select
                      value={row.axleType}
                      onValueChange={(v) => {
                        const toSpare = isSpareAxle(v);
                        updateRow(i, {
                          axleType: v as AxleType,
                          // El auxilio lleva 1 o 2; los ejes, 2 o 4
                          ...(toSpare && row.wheels === 4 ? { wheels: 1 } : {}),
                          ...(!toSpare && row.wheels === 1 ? { wheels: 2 } : {}),
                        });
                      }}
                    >
                      <SelectTrigger aria-label={`Tipo del eje ${i + 1}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.values(AxleType).map((t) => (
                          <SelectItem
                            key={t}
                            value={t}
                            // Un solo eje de auxilios por plantilla
                            disabled={
                              isSpareAxle(t) &&
                              hasSpareRow &&
                              !isSpareAxle(row.axleType)
                            }
                          >
                            {axleTypeLabels[t]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={String(row.wheels)}
                      onValueChange={(v) =>
                        updateRow(i, { wheels: Number(v) as 1 | 2 | 4 })
                      }
                    >
                      <SelectTrigger aria-label={`Ruedas: ${rowLabel(rows, i)}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {isSpareAxle(row.axleType) ? (
                          <>
                            <SelectItem value="1">1 auxilio</SelectItem>
                            <SelectItem value="2">2 auxilios</SelectItem>
                          </>
                        ) : (
                          <>
                            <SelectItem value="2">2 simples</SelectItem>
                            <SelectItem value="4">4 duales</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                    <Select
                      value={row.tireSizeId}
                      onValueChange={(v) => updateRow(i, { tireSizeId: v })}
                    >
                      <SelectTrigger
                        aria-label={`Medida del eje ${i + 1}`}
                        className="font-mono text-xs"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_SIZE}>Sin medida</SelectItem>
                        {tireSizes.map((size) => (
                          <SelectItem
                            key={size.id}
                            value={String(size.id)}
                            className="font-mono text-xs"
                          >
                            {size.mainCode}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      value={row.description}
                      onChange={(e) =>
                        updateRow(i, { description: e.target.value })
                      }
                      placeholder="Descripción"
                      aria-label={`Descripción del eje ${i + 1}`}
                      className="order-last col-span-full"
                    />
                    <div className="flex">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={i === 0}
                        onClick={() => moveRow(i, -1)}
                        aria-label="Subir eje"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={i === rows.length - 1}
                        onClick={() => moveRow(i, 1)}
                        aria-label="Bajar eje"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={rows.length <= 1}
                        onClick={() =>
                          setRows((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        aria-label="Quitar eje"
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Vista previa</Label>
            <ChassisAxleDiagram axles={preview} />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={!canSave || saving}>
            {saving ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear plantilla"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
