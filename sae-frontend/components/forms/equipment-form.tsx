// filepath: sae-frontend/components/forms/equipment-form.tsx
"use client";

import React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Combobox } from "@/components/ui/combobox-simple";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { EquipmentStatus, FuelType } from "@/lib/types/shared/enums";
import {
  equipmentFormSchema,
  type EquipmentFormData,
} from "@/lib/validations/equipment";
import {
  useEquipmentCategories,
  useEquipmentTypes,
  useEquipmentModels,
  useEquipmentVersions,
} from "@/lib/hooks/useEquipments";
import { useEquipments } from "@/lib/hooks/useEquipments";
import { useCompanies } from "@/lib/hooks/useCompanies";
import { useDefaultCompanyId } from "@/lib/hooks/useActiveCompany";
import { useToast } from "@/components/ui/toaster";
import { useUniqueValidator } from "@/lib/hooks/useUniqueValidator";

interface EquipmentFormProps {
  onSuccess?: (data: EquipmentFormData) => void;
  onCancel?: () => void;
  defaultValues?: Partial<EquipmentFormData>;
  isEdit?: boolean;
  /** Nombre del titular actual (se muestra de sólo lectura al editar). */
  currentCompanyName?: string;
}

export function EquipmentForm({
  onSuccess,
  onCancel,
  defaultValues,
  isEdit = false,
  currentCompanyName,
}: EquipmentFormProps) {
  const { toast } = useToast();

  const categoriesQuery = useEquipmentCategories().useGetAll();
  const categories = Array.isArray(categoriesQuery.data)
    ? categoriesQuery.data
    : categoriesQuery.data?.data || [];

  // limit 0: todas las empresas. Con el default (10) las que quedaban fuera
  // de la primera página no aparecían y el equipo editado perdía su empresa.
  // Sólo empresas propias: un equipo no puede tener de titular a un tercero.
  const companiesQuery = useCompanies({ take: 0, isOwn: true });
  // Con titular, la empresa no se edita acá: se cambia con "Cambiar titular".
  const ownerLocked = isEdit && !!defaultValues?.companyId;
  const companies = companiesQuery.data as unknown;
  const companiesList = ((companies as { data?: unknown })?.data ||
    companies ||
    []) as Array<{
    id: number;
    name: string;
    businessName?: string | null;
    cuit?: string | null;
  }>;
  const [openCompanies, setOpenCompanies] = React.useState(false);

  const form = useForm<EquipmentFormData>({
    resolver: zodResolver(equipmentFormSchema),
    defaultValues: {
      internalCode: "",
      name: "",
      description: "",
      observation: "",
      year: undefined,
      licensePlate: "",
      chassis: "",
      engine: "",
      color: "",
      // information: "",
      fuelType: FuelType.NONE,
      status: EquipmentStatus.ACTIVE,
      companyId: undefined, // En el alta se precarga la empresa activa (ver abajo)
      categoryId: undefined,
      typeId: undefined,
      modelId: undefined,
      versionId: undefined,
      ...defaultValues,
    },
  });

  // Alta: precarga la empresa activa (o la por defecto del usuario con
  // "Todas"), si el usuario todavía no eligió otra.
  const defaultCompanyId = useDefaultCompanyId();
  React.useEffect(() => {
    if (isEdit || !defaultCompanyId) return;
    if (!form.getValues("companyId")) {
      form.setValue("companyId", defaultCompanyId);
    }
  }, [isEdit, defaultCompanyId, form]);

  // Reset form when defaultValues change (for edit mode)
  React.useEffect(() => {
    if (defaultValues) {
      form.reset(defaultValues);
      // Force re-render of dependent fields
      if (defaultValues.categoryId) {
        form.setValue("categoryId", defaultValues.categoryId);
      }
      if (defaultValues.typeId) {
        form.setValue("typeId", defaultValues.typeId);
      }
      if (defaultValues.modelId) {
        form.setValue("modelId", defaultValues.modelId);
      }
      if (defaultValues.versionId) {
        form.setValue("versionId", defaultValues.versionId);
      }
    }
  }, [defaultValues, form]);

  const selectedCategoryId = form.watch("categoryId");
  const selectedTypeId = form.watch("typeId");
  const selectedModelId = form.watch("modelId");

  const { useGetByCategory } = useEquipmentTypes();
  const { data: typesData } = useGetByCategory(selectedCategoryId || 0);
  const types = Array.isArray(typesData)
    ? typesData
    : (typesData as any)?.data || [];

  const { useGetByType } = useEquipmentModels();
  const { data: modelsRaw } = useGetByType(selectedTypeId || 0);
  const models = ((modelsRaw as any)?.data || modelsRaw || []) as Array<{
    id: number;
    name: string;
    brand?: { name: string } | null;
  }>;
  // "Marca - Modelo", ordenado por marca y luego por modelo
  const modelOptions = models
    .map((model) => ({
      value: model.id.toString(),
      label: model.brand?.name
        ? `${model.brand.name} - ${model.name}`
        : model.name,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "es"));

  const { data: versions = [] } =
    useEquipmentVersions().useGetByModel(selectedModelId);
  const versionOptions = versions.map((version) => ({
    value: version.id.toString(),
    label: version.name,
  }));

  const { useCreate, useUpdate } = useEquipments();
  const { mutate: createEquipment, isPending } = useCreate();

  const { mutate: updateEquipment, isPending: updating } = useUpdate();

  const engine = form.watch("engine");
  const { exists: engineExists, checking } = useUniqueValidator({
    model: "Equipment",
    field: "engine",
    value: engine || "",
    excludeId: isEdit ? String((defaultValues as any)?.id) : undefined,
  });

  const handleSubmit = (data: EquipmentFormData) => {
    const submitData = {
      ...data,
      // null (no undefined) para que al editar se puedan quitar modelo y versión.
      modelId: data.modelId ?? null,
      versionId: data.modelId ? (data.versionId ?? null) : null,
      status: data.status as EquipmentStatus,
      fuelType: data.fuelType as FuelType,
    };

    if (isEdit) {
      // Update existing equipment
      updateEquipment(
        { id: (defaultValues as any)?.id, data: submitData },
        {
          onSuccess: () => {
            toast({
              title: "Equipo actualizado",
              description: "Los cambios se han guardado correctamente.",
              variant: "success",
            });
            onSuccess?.(data);
          },
          onError: (error: any) => {
            // Handle specific error types
            if (error?.response?.status === 409) {
              const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                "Ya existe un equipo con este número de motor, patente o código interno.";
              toast({
                title: "Error de duplicado",
                description: errorMessage,
                variant: "error",
              });
            } else {
              toast({
                title: "Error al actualizar equipo",
                description: error?.message || "Intenta nuevamente.",
                variant: "error",
              });
            }
          },
        },
      );
    } else {
      // Create new equipment
      createEquipment(submitData, {
        onSuccess: () => {
          toast({
            title: "Equipo creado",
            description: "El equipo se ha registrado correctamente.",
            variant: "success",
          });
          onSuccess?.(data);
        },
        onError: (error: any) => {
          // Handle specific error types
          if (error?.response?.status === 409) {
            const errorMessage =
              error?.response?.data?.message ||
              error?.message ||
              "Ya existe un equipo con este número de motor, patente o código interno.";
            toast({
              title: "Error de duplicado",
              description: errorMessage,
              variant: "error",
            });
          } else {
            toast({
              title: "Error al crear equipo",
              description: error?.message || "Intenta nuevamente.",
              variant: "error",
            });
          }
        },
      });
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        {/* Información básica */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="internalCode"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Código Interno</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Ej: EQ-00123"
                    {...field}
                    disabled={isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Ej: Camión Volvo FH"
                    {...field}
                    disabled={isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Clasificación */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <FormField
            control={form.control}
            name="categoryId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Categoría</FormLabel>
                <Select
                  onValueChange={(value) => {
                    field.onChange(Number(value));
                    form.setValue("typeId", undefined);
                    form.setValue("modelId", undefined);
                    form.setValue("versionId", undefined);
                  }}
                  defaultValue={field.value?.toString()}
                  disabled={isPending}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona categoría" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem
                        key={category.id}
                        value={category.id.toString()}
                      >
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="typeId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo</FormLabel>
                <FormControl>
                  <Combobox
                    options={types
                      .filter((type: any) =>
                        type.name.toLowerCase().includes(""),
                      )
                      .sort((a: any, b: any) => a.name.localeCompare(b.name))
                      .map((type: any) => ({
                        value: type.id.toString(),
                        label: type.name,
                      }))}
                    value={field.value?.toString() || ""}
                    onValueChange={(value) => {
                      field.onChange(value ? Number(value) : undefined);
                      form.setValue("modelId", undefined);
                      form.setValue("versionId", undefined);
                    }}
                    placeholder="Selecciona tipo"
                    searchPlaceholder="Buscar tipo..."
                    disabled={isPending || !selectedCategoryId}
                    caseSensitive={false}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="modelId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Modelo</FormLabel>
                <FormControl>
                  <Combobox
                    options={modelOptions}
                    value={field.value?.toString() || ""}
                    onValueChange={(value) => {
                      field.onChange(value ? Number(value) : undefined);
                      form.setValue("versionId", undefined);
                    }}
                    placeholder="Selecciona modelo"
                    searchPlaceholder="Buscar marca o modelo..."
                    disabled={isPending || !selectedTypeId}
                    caseSensitive={false}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="versionId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Versión</FormLabel>
                <FormControl>
                  <Combobox
                    options={versionOptions}
                    value={field.value?.toString() || ""}
                    onValueChange={(value) =>
                      field.onChange(value ? Number(value) : undefined)
                    }
                    placeholder={
                      selectedModelId && versionOptions.length === 0
                        ? "El modelo no tiene versiones"
                        : "Selecciona versión"
                    }
                    searchPlaceholder="Buscar versión..."
                    disabled={
                      isPending || !selectedModelId || versionOptions.length === 0
                    }
                    caseSensitive={false}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Identificación */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="licensePlate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Patente</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Ej: ABC-123"
                    {...field}
                    disabled={isPending || updating}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="chassis"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Chasis</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Número de chasis"
                    {...field}
                    disabled={isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Más identificación */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <FormField
            control={form.control}
            name="engine"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Motor</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Número de motor"
                    {...field}
                    disabled={isPending}
                  />
                </FormControl>

                {engineExists && (
                  <FormMessage>Este número de motor ya existe</FormMessage>
                )}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="year"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Año</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="2023"
                    value={field.value || ""}
                    onChange={(e) =>
                      field.onChange(
                        e.target.value ? Number(e.target.value) : undefined,
                      )
                    }
                    disabled={isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="color"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Color</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Ej: Blanco"
                    {...field}
                    disabled={isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Estado y empresa */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Estado</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  disabled={isPending}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona estado" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={EquipmentStatus.ACTIVE}>
                      Activo
                    </SelectItem>
                    <SelectItem value={EquipmentStatus.INACTIVE}>
                      Inactivo
                    </SelectItem>
                    <SelectItem value={EquipmentStatus.MAINTENANCE}>
                      En mantenimiento
                    </SelectItem>
                    <SelectItem value={EquipmentStatus.RETIRED}>
                      Retirado
                    </SelectItem>
                    <SelectItem value={EquipmentStatus.SOLD}>
                      Vendido
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {ownerLocked ? (
            <FormItem className="flex flex-col">
              <FormLabel>Titular</FormLabel>
              <div className="flex h-9 items-center rounded-md border bg-muted/50 px-3 text-sm">
                {currentCompanyName ?? `Empresa ${defaultValues?.companyId}`}
              </div>
              <FormDescription>
                Para cambiar el titular usá «Cambiar titular» en la sección
                Titulares de la ficha del equipo.
              </FormDescription>
            </FormItem>
          ) : (
          <FormField
            control={form.control}
            name="companyId"
            render={({ field }) => {
              const selectedCompany = companiesList.find(
                (c) => c.id === field.value
              );
              return (
                <FormItem className="flex flex-col">
                  <FormLabel>Empresa</FormLabel>
                  <Popover open={openCompanies} onOpenChange={setOpenCompanies}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={openCompanies}
                          disabled={isPending}
                          className={cn(
                            "w-full justify-between font-normal",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          <span className="truncate">
                            {selectedCompany?.name ??
                              (companiesQuery.isPending
                                ? "Cargando empresas…"
                                : "Selecciona empresa")}
                          </span>
                          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-(--radix-popover-trigger-width) min-w-80 p-0"
                      align="start"
                    >
                      <Command>
                        <CommandInput placeholder="Buscar por nombre o CUIT…" />
                        <CommandList>
                          <CommandEmpty>No se encontraron empresas.</CommandEmpty>
                          <CommandGroup>
                            {companiesList.map((company) => (
                              <CommandItem
                                key={company.id}
                                value={`${company.id} ${company.name} ${company.businessName ?? ""} ${company.cuit ?? ""}`}
                                onSelect={() => {
                                  form.setValue("companyId", company.id, {
                                    shouldValidate: true,
                                    shouldDirty: true,
                                  });
                                  setOpenCompanies(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "size-4 shrink-0",
                                    company.id === field.value
                                      ? "opacity-100"
                                      : "opacity-0"
                                  )}
                                />
                                <span className="flex min-w-0 flex-col">
                                  <span className="truncate">{company.name}</span>
                                  {company.cuit && (
                                    <span className="text-xs text-muted-foreground">
                                      CUIT {company.cuit}
                                    </span>
                                  )}
                                </span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              );
            }}
          />
          )}
        </div>

        {/* Tipo de Combustible */}
        <FormField
          control={form.control}
          name="fuelType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tipo de Combustible</FormLabel>
              <Select
                onValueChange={field.onChange}
                defaultValue={field.value}
                disabled={isPending}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona tipo de combustible" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="DIESEL">Diésel</SelectItem>
                  <SelectItem value="GASOLINE">Nafta/Gasolina</SelectItem>
                  <SelectItem value="ELECTRIC">Eléctrico</SelectItem>
                  <SelectItem value="HYBRID">Híbrido</SelectItem>
                  <SelectItem value="LPG">GNC</SelectItem>
                  <SelectItem value="CNG">GNC</SelectItem>
                  <SelectItem value="NONE">Ninguno</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Descripciones */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Descripción</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Descripción general del equipo..."
                    className="resize-none"
                    rows={3}
                    {...field}
                    disabled={isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="observation"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Observaciones</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Observaciones adicionales..."
                    className="resize-none"
                    rows={3}
                    {...field}
                    disabled={isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Botones */}
        <div className="flex justify-end gap-2 pt-4">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isPending}
            >
              Cancelar
            </Button>
          )}
          <Button type="submit" disabled={isPending || updating}>
            {isPending || updating
              ? isEdit
                ? "Actualizando..."
                : "Creando..."
              : isEdit
                ? "Actualizar Equipo"
                : "Crear Equipo"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
