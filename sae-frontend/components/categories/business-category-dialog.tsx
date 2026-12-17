// filepath: sae-frontend/components/categories/business-category-dialog.tsx
"use client";

import {
  useCreateBusinessCategory,
  useUpdateBusinessCategory,
} from "@/lib/hooks/useCompanies";
import type { BusinessCategory } from "@/lib/types/domain/company";
import { FormDialog } from "@/components/ui/form-dialog";
import { useToast } from "@/components/ui/toaster";
import { BusinessCategoryForm } from "@/components/forms/business-category-form";
import type { BusinessCategoryFormData } from "@/lib/validations/company";

export interface BusinessCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  category?: BusinessCategory | null;
}

export function BusinessCategoryDialog({
  open,
  onOpenChange,
  mode,
  category,
}: BusinessCategoryDialogProps) {
  const { toast } = useToast();
  const { mutate: createCategory, isPending: creating } =
    useCreateBusinessCategory();
  const { mutate: updateCategory, isPending: updating } =
    useUpdateBusinessCategory();

  const onSubmit = (data: BusinessCategoryFormData) => {
    if (mode === "create") {
      createCategory(
        { name: data.name, code: data.code, information: data.information },
        {
          onSuccess: () => {
            toast({
              title: "Rubro creado",
              description: `"${data.name}" creada correctamente.`,
              variant: "success",
            });
            onOpenChange(false);
          },
          onError: (e: any) => {
            toast({
              title: "Error al crear rubro",
              description: e?.message || "Intenta nuevamente.",
              variant: "error",
            });
          },
        }
      );
    } else if (mode === "edit" && category) {
      updateCategory(
        {
          id: category.id,
          data: {
            name: data.name,
            code: data.code,
            information: data.information,
          },
        },
        {
          onSuccess: () => {
            toast({
              title: "Rubro actualizado",
              description: `"${data.name}" guardada.`,
              variant: "success",
            });
            onOpenChange(false);
          },
          onError: (e: any) => {
            toast({
              title: "Error al actualizar rubro",
              description: e?.message || "Intenta nuevamente.",
              variant: "error",
            });
          },
        }
      );
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={mode === "create" ? "Crear rubro" : "Editar rubro"}
      description={
        mode === "create"
          ? "Completa los datos para crear un nuevo rubro."
          : "Modifica los datos del rubro."
      }
    >
      <BusinessCategoryForm
        onSubmit={onSubmit}
        isLoading={creating || updating}
        defaultValues={
          mode === "edit" && category
            ? {
                name: category.name,
                code: category.code || "",
                information: category.information || "",
              }
            : undefined
        }
        isEdit={mode === "edit"}
        onCancel={() => onOpenChange(false)}
        error={null}
      />
    </FormDialog>
  );
}
