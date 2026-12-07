// filepath: sae-frontend/components/tire/tire-assignments-dialog.tsx
"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Loader2, Truck, MapPin, Search } from "lucide-react";
import { useToast } from "@/components/ui/toaster";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TiresService } from "@/lib/api/tires/tires.service";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { TireAssignmentsService } from "@/lib/api/tires";
import {
  mountTireSchema,
  type MountTireFormData,
} from "@/lib/validations/tire";
import type { TirePositionConfig } from "@/lib/types/domain/tire";
import type { Equipment } from "@/lib/types/domain/equipment";

interface TireAssignmentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedPosition: TirePositionConfig | null;
  selectedEquipment: Pick<Equipment, "id" | "name"> | null;
}

export function TireAssignmentsDialog({
  open,
  onOpenChange,
  selectedPosition,
  selectedEquipment,
}: TireAssignmentsDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedTireId, setSelectedTireId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const [showAllSizes, setShowAllSizes] = useState(false);

  // Medida especificada para el eje de la posición (la heredan sus ruedas)
  const requiredSize = selectedPosition?.axle?.tireSize ?? null;
  const filterBySize = !!requiredSize && !showAllSizes;

  // Stock disponible, filtrado en el backend por la medida del eje
  // Se consulta al abrir y sin caché: otro usuario puede haber montado o
  // cargado neumáticos mientras la pantalla estaba abierta.
  const tiresQuery = {
    status: "IN_STOCK",
    limit: 0,
    ...(filterBySize ? { sizeId: requiredSize!.id } : {}),
  } as const;
  const { data: tiresData, isLoading: tiresLoading } = useQuery({
    queryKey: ["tires", "list", tiresQuery],
    queryFn: () => TiresService.getAll(tiresQuery),
    enabled: open,
    staleTime: 0,
  });

  // Form
  const form = useForm<MountTireFormData>({
    resolver: zodResolver(mountTireSchema),
    defaultValues: {
      tireId: 0,
      equipmentId: selectedEquipment?.id,
      position: selectedPosition?.positionKey || "",
      kmAtStart: 0,
      mountDate: new Date().toISOString().split("T")[0], // Today's date
      note: "",
    },
  });

  // Reinicializar el formulario al abrir (o si cambia la posición/equipo):
  // tras un montaje exitoso el reset deja equipmentId/position vacíos y, si se
  // reabre sobre la misma posición, la validación fallaba sin mostrar error.
  React.useEffect(() => {
    if (!open) return;
    form.reset({
      tireId: 0,
      equipmentId: selectedEquipment?.id,
      position: selectedPosition?.positionKey || "",
      kmAtStart: 0,
      mountDate: new Date().toISOString().split("T")[0],
      note: "",
    });
    setSelectedTireId(null);
    setSearchTerm("");
    setShowAllSizes(false);
  }, [open, selectedPosition, selectedEquipment, form]);

  const onSubmit = async (data: MountTireFormData) => {
    if (!selectedPosition) return;

    setIsSubmitting(true);
    try {
      const { warnings } = await TireAssignmentsService.mount({
        tireId: data.tireId,
        positionConfigId: selectedPosition.id,
        // 0 = "sin lectura": enviarlo inflaría totalKm al desmontar
        kmAtStart: data.kmAtStart ? data.kmAtStart : undefined,
        mountDate: data.mountDate,
        note: data.note || "",
      });

      // El neumático deja de estar IN_STOCK: refrescar listados de neumáticos
      queryClient.invalidateQueries({ queryKey: ["tires"] });

      toast({
        title: "Neumático asignado",
        description:
          "El neumático ha sido asignado exitosamente a la posición.",
        variant: "success",
      });
      if (warnings.length) {
        toast({
          title: "Atención: revisá la medida",
          description: warnings.join(" · "),
          variant: "warning",
        });
      }

      onOpenChange(false);
      form.reset();
      setSelectedTireId(null);
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error && error.message
            ? error.message
            : "No se pudo asignar el neumático. Intente nuevamente.",
        variant: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const availableTires = tiresData?.data || [];

  // Filter tires based on search term
  const filteredTires = availableTires.filter(
    (tire: any) =>
      searchTerm === "" ||
      tire.serialNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tire.model?.brand?.name
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      tire.model?.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tire.model?.size?.mainCode
        .toLowerCase()
        .includes(searchTerm.toLowerCase())
  );

  const selectedTire = availableTires.find((t: any) => t.id === selectedTireId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="w-5 h-5" />
            Asignar Neumático
          </DialogTitle>
          <DialogDescription>
            Selecciona un neumático disponible para asignar a la posición
            seleccionada.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Position Info */}
            {selectedPosition && (
              <div className="p-4 rounded-lg bg-muted">
                <div className="flex items-center gap-2 mb-2">
                  <MapPin className="w-4 h-4" />
                  <span className="font-medium">Posición Seleccionada</span>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Posición:</span>
                    <Badge variant="secondary" className="ml-2">
                      {selectedPosition.positionKey}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Tipo:</span>
                    <span className="ml-2">
                      {selectedPosition.isDual ? "Dual" : "Simple"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Lado:</span>
                    <span className="ml-2">{selectedPosition.side}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Equipo:</span>
                    <span className="ml-2">
                      {selectedEquipment?.name || "No seleccionado"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <Separator />

            {/* Medida del eje: filtra el stock ofrecido */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-sm">
              {requiredSize ? (
                <span>
                  Medida del eje:{" "}
                  <span className="font-mono font-semibold">
                    {requiredSize.mainCode}
                  </span>
                </span>
              ) : (
                <span className="text-muted-foreground">
                  El eje no tiene medida definida: se muestra todo el stock.
                </span>
              )}
              {requiredSize && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="show-all-sizes"
                    checked={showAllSizes}
                    onCheckedChange={(v) => {
                      setShowAllSizes(v === true);
                      setSelectedTireId(null);
                      form.setValue("tireId", 0);
                    }}
                  />
                  <Label
                    htmlFor="show-all-sizes"
                    className="text-xs font-normal"
                  >
                    Mostrar otras medidas
                  </Label>
                </div>
              )}
            </div>

            {/* Tire Selection with Search */}
            <FormField
              control={form.control}
              name="tireId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Neumático Disponible</FormLabel>
                  <Select
                    onValueChange={(value) => {
                      const tireId = parseInt(value);
                      field.onChange(tireId);
                      setSelectedTireId(tireId);
                    }}
                    value={field.value?.toString() || ""}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona un neumático" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {/* Search Input inside Select */}
                      <div className="p-2 border-b">
                        <div className="relative">
                          <Search className="absolute w-4 h-4 transform -translate-y-1/2 left-3 top-1/2 text-muted-foreground" />
                          <Input
                            placeholder="Buscar neumáticos..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 pl-10"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          />
                        </div>
                      </div>

                      {tiresLoading ? (
                        <div className="p-2 text-center text-muted-foreground">
                          <Loader2 className="w-4 h-4 mx-auto mb-2 animate-spin" />
                          Cargando neumáticos...
                        </div>
                      ) : filteredTires.length === 0 ? (
                        <div className="p-2 text-center text-muted-foreground">
                          {searchTerm
                            ? "No se encontraron neumáticos"
                            : filterBySize
                              ? `No hay neumáticos en stock de ${requiredSize!.mainCode}`
                              : "No hay neumáticos disponibles"}
                        </div>
                      ) : (
                        filteredTires.map((tire: any) => (
                          <SelectItem key={tire.id} value={tire.id.toString()}>
                            <div className="flex items-center justify-between w-full">
                              <span>
                                #{tire.serialNumber} - {tire.model?.brand?.name}{" "}
                                {tire.model?.name}
                              </span>
                              <Badge
                                variant="outline"
                                className={
                                  requiredSize &&
                                  tire.model?.size?.id !== requiredSize.id
                                    ? "ml-2 border-amber-300 bg-amber-50 text-amber-800"
                                    : "ml-2"
                                }
                              >
                                {tire.model?.size?.mainCode}
                              </Badge>
                            </div>
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Selected Tire Info */}
            {selectedTire && (
              <div className="p-4 border border-blue-200 rounded-lg bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800">
                <h4 className="mb-2 font-medium text-blue-900 dark:text-blue-100">
                  Neumático Seleccionado
                </h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Serial:</span>
                    <span className="ml-2 font-mono">
                      #{selectedTire.serialNumber}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Marca:</span>
                    <span className="ml-2">
                      {selectedTire.model?.brand?.name}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Modelo:</span>
                    <span className="ml-2">{selectedTire.model?.name}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Medida:</span>
                    <span className="ml-2">
                      {selectedTire.model?.size?.mainCode}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* KM at Start */}
            <FormField
              control={form.control}
              name="kmAtStart"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kilómetros al Inicio</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      placeholder="0"
                      {...field}
                      onChange={(e) =>
                        field.onChange(parseInt(e.target.value) || 0)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Mount Date */}
            <FormField
              control={form.control}
              name="mountDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Fecha de Montaje</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Notes */}
            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notas (Opcional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Observaciones sobre la asignación..."
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Asignando...
                  </>
                ) : (
                  <>
                    <Truck className="w-4 h-4 mr-2" />
                    Asignar Neumático
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
