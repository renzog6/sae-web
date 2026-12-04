// filepath: sae-frontend/components/equipment/equipment-axle-configurator.tsx
"use client";

import React, { useState, useMemo } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Badge } from "@/components/ui/badge";
import { Save, Settings, Eye, Plus, Trash2 } from "lucide-react";
import {
  ChassisAxleDiagram,
  type ChassisAxle,
} from "@/components/tire/chassis-axle-diagram";
import { buildAxleSlots } from "@/lib/utils/axle-layout";
import { useTireSizeOptions } from "@/lib/hooks/useAxleTireSizes";
import { EquipmentSelector } from "@/components/equipment/equipment-selector";
import { useEquipments, useEquipmentAxles } from "@/lib/hooks/useEquipments";
import { axleTypeLabels } from "@/lib/constants";
import { AxleType, TireSide } from "@/lib/types/shared/enums";
import type { TirePositionConfig } from "@/lib/types/domain/tire";
import type { Equipment, EquipmentAxle } from "@/lib/types/domain/equipment";
import { EquipmentAxlesService } from "@/lib/api/equipments";
import { useTirePositions } from "@/lib/hooks/useTires";

interface Props {
  equipmentId?: number;
  onComplete?: (axle?: EquipmentAxle) => void;
}

interface PositionForm {
  positionKey: string;
  side: TireSide | "";
  isDual: boolean;
}

export const EquipmentAxleConfigurator: React.FC<Props> = ({
  equipmentId,
  onComplete,
}) => {
  // Form state
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<number | null>(
    equipmentId || null
  );
  const [searchTerm, setSearchTerm] = useState("");

  const [axleForm, setAxleForm] = useState({
    order: "",
    axleType: "" as AxleType | "",
    wheelCount: "",
    description: "",
    tireSizeId: "",
  });
  const { data: tireSizes = [] } = useTireSizeOptions();

  const [positions, setPositions] = useState<PositionForm[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  // Data fetching
  const { useGetAll: useEquipmentList } = useEquipments();
  const { data: equipmentsData, isLoading: equipmentsLoading } =
    useEquipmentList({
      page: 1,
      limit: 0, // 0 = todos (el selector filtra localmente)
      status: "ACTIVE",
    });

  // Fetch existing axles for selected equipment
  const { useGetAll: useGetAxles } = useEquipmentAxles();
  const { data: existingAxles, isLoading: axlesLoading } = useGetAxles({
    equipmentId: selectedEquipmentId || 0,
  });

  // Fetch positions for selected equipment
  const { useGetByEquipment } = useTirePositions();
  const { data: existingPositions, isLoading: positionsLoading } =
    useGetByEquipment(selectedEquipmentId || 0);

  // Mutation for creating axle with positions
  const { useCreateAxleWithPositions } = useEquipmentAxles();
  const createAxleMutation = useCreateAxleWithPositions();

  const equipments: Equipment[] = Array.isArray(equipmentsData)
    ? equipmentsData
    : (equipmentsData as any)?.data ?? [];

  // Generate positions based on wheelCount (orden físico izq → der, DI/DD en
  // el eje 1 direccional, duales Ext/Int para 4 ruedas)
  const generatePositions = (
    wheelCount: number,
    axleOrder: number,
    axleType: AxleType | "" = axleForm.axleType
  ): PositionForm[] => {
    const minWheels = axleType === AxleType.SPARE ? 1 : 2;
    if (!wheelCount || wheelCount < minWheels) return [];
    return buildAxleSlots(axleOrder, axleType, wheelCount).map((slot) => ({
      positionKey: slot.positionKey,
      side: slot.side,
      isDual: slot.isDual,
    }));
  };

  // Auto-generate positions when wheelCount changes
  const handleWheelCountChange = (value: string) => {
    setAxleForm((prev) => ({ ...prev, wheelCount: value }));

    const count = parseInt(value);
    const order = parseInt(axleForm.order);
    if (count && order) {
      const generated = generatePositions(count, order);
      setPositions(generated);
    }
  };

  // Preview del eje en el diagrama de chasis
  const previewChassis: ChassisAxle[] = useMemo(
    () => [
      {
        id: "preview",
        order: parseInt(axleForm.order) || 0,
        axleType: axleForm.axleType || AxleType.DRIVE,
        description: axleForm.description,
        tireSize:
          tireSizes.find((s) => String(s.id) === axleForm.tireSizeId)
            ?.mainCode ?? null,
        slots: positions.map((pos, index) => ({
          id: index + 1,
          positionKey: pos.positionKey || "?",
          positionNumber:
            axleForm.axleType === AxleType.SPARE ? null : index + 1,
          side: pos.side || TireSide.LEFT,
          isDual: pos.isDual,
        })),
      },
    ],
    [axleForm, positions, tireSizes]
  );

  const handleSubmit = async () => {
    try {
      await createAxleMutation.mutateAsync({
        axle: {
          equipmentId: selectedEquipmentId!,
          order: parseInt(axleForm.order),
          axleType: axleForm.axleType as AxleType,
          wheelCount: parseInt(axleForm.wheelCount),
          description: axleForm.description,
          tireSizeId: axleForm.tireSizeId ? Number(axleForm.tireSizeId) : null,
        },
        positions: positions.map((pos) => ({
          positionKey: pos.positionKey,
          side: pos.side,
          isDual: pos.isDual,
        })),
      });

      // Reset form after successful creation
      setAxleForm({
        order: "",
        axleType: "" as AxleType | "",
        wheelCount: "",
        description: "",
        tireSizeId: "",
      });
      setPositions([]);

      onComplete?.(undefined);
    } catch (error) {
      console.error("Error creating axle with positions:", error);
      alert("Error al crear el eje con posiciones");
    }
  };

  const addPosition = () => {
    setPositions((prev) => [
      ...prev,
      {
        positionKey: "",
        side: "" as TireSide | "",
        isDual: false,
      },
    ]);
  };

  const updatePosition = (
    index: number,
    field: keyof PositionForm,
    value: any
  ) => {
    setPositions((prev) =>
      prev.map((pos, i) => (i === index ? { ...pos, [field]: value } : pos))
    );
  };

  const removePosition = (index: number) => {
    setPositions((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-6">
      {/* Equipment Selection - Only show if no equipmentId provided */}
      {!equipmentId && (
        <Card>
          <CardContent>
            <div className="flex justify-between">
              <div>
                {equipmentsLoading ? (
                  <div className="flex items-center justify-center p-8">
                    <div className="text-muted-foreground">
                      Cargando equipos...
                    </div>
                  </div>
                ) : (
                  <EquipmentSelector
                    equipments={equipments}
                    selectedEquipmentId={selectedEquipmentId}
                    setSelectedEquipmentId={setSelectedEquipmentId}
                    searchTerm={searchTerm}
                    setSearchTerm={setSearchTerm}
                  />
                )}
              </div>
              {/* Info de Ejes*/}
              <div className="flex flex-col items-start justify-center ml-4">
                {selectedEquipmentId ? (
                  <div className="space-y-2">
                    {axlesLoading ? (
                      <p className="text-sm text-muted-foreground">
                        Cargando información de ejes...
                      </p>
                    ) : existingAxles &&
                      Array.isArray(existingAxles) &&
                      existingAxles.length > 0 ? (
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-green-700">
                          ✓ Tiene {existingAxles.length} eje
                          {existingAxles.length !== 1 ? "s" : ""} configurado
                          {existingAxles.length !== 1 ? "s" : ""}
                        </p>
                        <div className="space-y-1 text-xs text-muted-foreground">
                          {existingAxles.map((axle: any) => (
                            <div
                              key={axle.id}
                              className="flex items-center gap-2"
                            >
                              <span className="font-medium">
                                Eje {axle.order}:
                              </span>
                              <span>{axle.wheelCount} ruedas</span>
                              <Badge variant="outline" className="text-xs">
                                {axleTypeLabels[axle.axleType as AxleType]}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-orange-600">
                        ⚠ No tiene ejes configurados
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-destructive">
                    Por favor, selecciona un equipo para continuar.
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Axle Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">2. Configuración del Eje</CardTitle>
          <CardDescription>
            Define las características básicas del eje
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="order">Orden del Eje *</Label>
              <Input
                id="order"
                type="number"
                placeholder="Ej: 1"
                value={axleForm.order}
                onChange={(e) => {
                  const value = e.target.value;
                  setAxleForm((prev) => ({ ...prev, order: value }));
                  const count = parseInt(axleForm.wheelCount);
                  const order = parseInt(value);
                  if (count && order) setPositions(generatePositions(count, order));
                }}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="axleType">Tipo de Eje *</Label>
              <Select
                value={axleForm.axleType}
                onValueChange={(value) => {
                  setAxleForm((prev) => ({
                    ...prev,
                    axleType: value as AxleType,
                  }));
                  const count = parseInt(axleForm.wheelCount);
                  const order = parseInt(axleForm.order);
                  if (count && order)
                    setPositions(
                      generatePositions(count, order, value as AxleType)
                    );
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar tipo de eje" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(axleTypeLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="wheelCount">Cantidad de Ruedas *</Label>
              <Input
                id="wheelCount"
                type="number"
                placeholder="Ej: 4"
                value={axleForm.wheelCount}
                onChange={(e) => handleWheelCountChange(e.target.value)}
                required
              />
              {axleForm.axleType === AxleType.SPARE && (
                <p className="text-xs text-muted-foreground">
                  Auxilios: 1 o 2. No se numeran con las ruedas ni suman km.
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <Label htmlFor="tireSizeId">Medida de neumático</Label>
            <Select
              value={axleForm.tireSizeId || "none"}
              onValueChange={(value) =>
                setAxleForm((prev) => ({
                  ...prev,
                  tireSizeId: value === "none" ? "" : value,
                }))
              }
            >
              <SelectTrigger id="tireSizeId" className="font-mono">
                <SelectValue placeholder="Sin definir" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin definir</SelectItem>
                {tireSizes.map((size) => (
                  <SelectItem
                    key={size.id}
                    value={String(size.id)}
                    className="font-mono"
                  >
                    {size.mainCode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Al asignar neumáticos se ofrece el stock de esta medida.
            </p>
          </div>

          <div className="mt-6 space-y-2">
            <Label htmlFor="description">Descripción</Label>
            <Textarea
              id="description"
              placeholder="Descripción opcional del eje..."
              value={axleForm.description}
              onChange={(e) =>
                setAxleForm((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              rows={3}
            />
          </div>
        </CardContent>
      </Card>

      {/* Positions Configuration */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">
                3. Posiciones de Neumáticos
              </CardTitle>
              <CardDescription>
                Configura las posiciones de neumáticos para este eje
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={addPosition}
                disabled={!axleForm.wheelCount}
              >
                <Plus className="w-4 h-4 mr-2" />
                Agregar Posición
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPreview(!showPreview)}
                disabled={positions.length === 0}
              >
                <Eye className="w-4 h-4 mr-2" />
                {showPreview ? "Ocultar" : "Vista Previa"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {positions.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <Settings className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>
                Configura la cantidad de ruedas para generar posiciones
                automáticamente
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {positions.map((position, index) => (
                <div
                  key={index}
                  className="flex items-center gap-4 p-4 border rounded-lg"
                >
                  <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label>Clave de Posición *</Label>
                      <Input
                        placeholder="Ej: E1I"
                        value={position.positionKey}
                        onChange={(e) =>
                          updatePosition(index, "positionKey", e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Lado *</Label>
                      <Select
                        value={position.side}
                        onValueChange={(value) =>
                          updatePosition(index, "side", value)
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar lado" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="LEFT">Izquierdo</SelectItem>
                          <SelectItem value="RIGHT">Derecho</SelectItem>
                          <SelectItem value="INNER">Interno</SelectItem>
                          <SelectItem value="OUTER">Externo</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Tipo</Label>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={position.isDual ? "default" : "secondary"}
                        >
                          {position.isDual ? "Dual" : "Simple"}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => removePosition(index)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Preview */}
      {showPreview && positions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Vista Previa del Diagrama</CardTitle>
            <CardDescription>
              Así se verá el eje con las posiciones configuradas
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChassisAxleDiagram axles={previewChassis} />
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-4">
        <Button variant="outline">Cancelar</Button>
        <Button
          onClick={handleSubmit}
          disabled={
            !selectedEquipmentId ||
            !axleForm.order ||
            !axleForm.axleType ||
            !axleForm.wheelCount ||
            positions.length === 0
          }
        >
          <Save className="w-4 h-4 mr-2" />
          Crear Eje Completo
        </Button>
      </div>
    </div>
  );
};
