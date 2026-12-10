// filepath: sae-frontend/components/employees/employee-vacation-dialog.tsx
"use client";

import { useMemo } from "react";
import { toast } from "sonner";
import {
  VacationType,
  type AvailableYear,
  type EmployeeVacation,
} from "@/lib/types/domain/employee";
import type { EmployeeVacationFormData } from "@/lib/validations/employee-vacation";
import { FormDialog } from "@/components/ui/form-dialog";
import { EmployeeVacationFormTaken } from "@/components/forms/employee-vacation-form-taken";
import { EmployeeVacationFormAssigned } from "@/components/forms/employee-vacation-form-assigned";
import { useEmployeeVacations } from "@/lib/hooks/useEmployeeVacations";
import { toDateInput } from "@/lib/utils/date";

export interface EmployeeVacationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeId: number;
  /** ASSIGNED (vacaciones anuales) o TAKEN (días tomados); no se muestra al usuario. */
  type: VacationType;
  /** Registro a editar; sin él, el diálogo crea uno nuevo. */
  vacation?: EmployeeVacation | null;
  /** Años con días disponibles, para elegir y validar. */
  availableYears?: AvailableYear[];
}

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Intentá nuevamente.";

/** Al editar días tomados, los días del propio registro vuelven a estar disponibles. */
function yearsForEdit(
  years: AvailableYear[],
  vacation: EmployeeVacation,
): AvailableYear[] {
  const own = years.find((y) => y.year === vacation.year);
  const restored: AvailableYear = own
    ? { ...own, available: own.available + vacation.days, taken: own.taken - vacation.days }
    : { year: vacation.year, available: vacation.days, assigned: vacation.days, taken: 0 };
  return [restored, ...years.filter((y) => y.year !== vacation.year)].sort(
    (a, b) => b.year - a.year,
  );
}

export function EmployeeVacationDialog({
  open,
  onOpenChange,
  employeeId,
  type,
  vacation,
  availableYears = [],
}: EmployeeVacationDialogProps) {
  const { useCreate, useUpdate } = useEmployeeVacations();
  const createVacation = useCreate();
  const updateVacation = useUpdate();
  const isEdit = !!vacation;
  const isPending = createVacation.isPending || updateVacation.isPending;

  const years = useMemo(
    () =>
      vacation && type === VacationType.TAKEN
        ? yearsForEdit(availableYears, vacation)
        : availableYears,
    [availableYears, vacation, type],
  );

  const onSubmit = (data: EmployeeVacationFormData) => {
    const callbacks = {
      onSuccess: () => {
        toast.success(isEdit ? "Vacaciones actualizadas" : "Vacaciones registradas");
        onOpenChange(false);
      },
      onError: (error: unknown) =>
        toast.error(
          isEdit
            ? "No se pudieron actualizar las vacaciones"
            : "No se pudieron registrar las vacaciones",
          { description: errorMessage(error) },
        ),
    };
    const dto = { ...data, type, employeeId };
    if (vacation) {
      updateVacation.mutate({ id: vacation.id, dto }, callbacks);
    } else {
      createVacation.mutate(dto, callbacks);
    }
  };

  const defaultValues = vacation
    ? {
        detail: vacation.detail ?? "",
        days: vacation.days,
        year: vacation.year,
        startDate: toDateInput(vacation.startDate),
        settlementDate:
          toDateInput(vacation.settlementDate) ||
          new Date().toISOString().slice(0, 10),
      }
    : undefined;

  const title = isEdit
    ? "Editar vacaciones"
    : type === VacationType.ASSIGNED
      ? "Agregar vacaciones anuales"
      : "Registrar días tomados";

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={
        isEdit
          ? "Modificá los datos del registro seleccionado."
          : type === VacationType.ASSIGNED
            ? "Días de vacaciones que corresponden al empleado en el año."
            : "Días de vacaciones que el empleado se toma."
      }
    >
      {type === VacationType.TAKEN ? (
        <EmployeeVacationFormTaken
          key={vacation?.id ?? "new"}
          onSubmit={onSubmit}
          isLoading={isPending}
          defaultValues={defaultValues}
          isEdit={isEdit}
          availableYears={years}
          onCancel={() => onOpenChange(false)}
          error={null}
        />
      ) : (
        <EmployeeVacationFormAssigned
          key={vacation?.id ?? "new"}
          onSubmit={onSubmit}
          isLoading={isPending}
          defaultValues={defaultValues}
          isEdit={isEdit}
          // Las anuales se cargan sólo para el año más reciente con saldo.
          availableYears={years[0] ? [years[0]] : []}
          onCancel={() => onOpenChange(false)}
          error={null}
        />
      )}
    </FormDialog>
  );
}
