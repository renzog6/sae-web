// filepath: sae-frontend/components/companies/company-form.tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { BusinessCategoryMultiSelect } from "./business-category-multi-select";
import { CompanySchema, type CompanyFormData } from "@/lib/validations/company";
// No se requieren hooks de categorías/ciudades aquí; se gestionan fuera

export interface CompanyFormProps {
  onSubmit: (data: CompanyFormData) => void;
  isLoading?: boolean;
  defaultValues?: Partial<CompanyFormData>;
  isEdit?: boolean;
  onCancel?: () => void;
  error?: string | null;
  /** Oculta el campo de rubros (la ficha los edita en su propia tarjeta). */
  hideCategories?: boolean;
}

export function CompanyForm({
  onSubmit,
  isLoading = false,
  defaultValues,
  isEdit = false,
  onCancel,
  error,
  hideCategories = false,
}: CompanyFormProps) {
  const form = useForm<CompanyFormData>({
    resolver: zodResolver(CompanySchema),
    defaultValues: {
      cuit: "",
      name: "",
      businessName: "",
      information: "",
      isOwn: false,
      ...(hideCategories ? {} : { businessCategoryIds: [] }),
      address: undefined,
      ...defaultValues,
    },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(({ businessCategoryIds, ...data }) =>
        onSubmit(hideCategories ? data : { ...data, businessCategoryIds })
      )} className="space-y-4">
        {error && (
          <div className="p-3 text-sm text-destructive border border-destructive/20 rounded-md bg-destructive/10">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre</FormLabel>
                <FormControl>
                  <Input placeholder="Nombre comercial" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="cuit"
            render={({ field }) => (
              <FormItem>
                <FormLabel>CUIT</FormLabel>
                <FormControl>
                  <Input
                    placeholder="30-12345678-9"
                    maxLength={13}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="businessName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Razón social</FormLabel>
                <FormControl>
                  <Input placeholder="Razón social (opcional)" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {!hideCategories && (
          <FormField
            control={form.control}
            name="businessCategoryIds"
            render={({ field }) => (
              <FormItem>
                <FormLabel id="company-categories-label">Rubros</FormLabel>
                <FormControl>
                  <BusinessCategoryMultiSelect
                    ariaLabelledBy="company-categories-label"
                    value={field.value ?? []}
                    onChange={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="isOwn"
          render={({ field }) => (
            <FormItem className="flex flex-row items-start gap-3 rounded-md border p-3">
              <FormControl>
                <Checkbox
                  checked={field.value === true}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                />
              </FormControl>
              <div className="space-y-1 leading-none">
                <FormLabel>Empresa propia</FormLabel>
                <p className="text-sm text-muted-foreground">
                  Marcala si pertenece al grupo. Sólo las empresas propias
                  pueden ser titulares de equipos, tener empleados, cajas,
                  liquidaciones y usuarios.
                </p>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="information"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Información</FormLabel>
              <FormControl>
                <Textarea placeholder="Notas opcionales..." {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex justify-end gap-3 pt-2">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isLoading}
            >
              Cancelar
            </Button>
          )}
          <Button
            type="submit"
            disabled={isLoading}
          >
            {isLoading
              ? isEdit
                ? "Guardando..."
                : "Creando..."
              : isEdit
              ? "Guardar"
              : "Crear"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
