// filepath: sae-frontend/components/employees/employee-incident-dialog.tsx
"use client";

import { toast } from "sonner";
import type { EmployeeIncident } from "@/lib/types/domain/history";
import { FormDialog } from "@/components/ui/form-dialog";
import {
  useCreateEmployeeIncident,
  useUpdateEmployeeIncident,
} from "@/lib/hooks/useHistory";
import { EmployeeIncidentForm } from "@/components/forms/employee-incident-form";
import type { EmployeeIncidentFormInput } from "@/lib/validations/employee-incident";
import { toDateInput } from "@/lib/utils/date";

export interface EmployeeIncidentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeId: number;
  /** Incidente a editar; sin él, el diálogo crea uno nuevo. */
  incident?: EmployeeIncident | null;
}

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Intentá nuevamente.";

export function EmployeeIncidentDialog({
  open,
  onOpenChange,
  employeeId,
  incident,
}: EmployeeIncidentDialogProps) {
  const createIncident = useCreateEmployeeIncident();
  const updateIncident = useUpdateEmployeeIncident();
  const isEdit = !!incident;

  const onSubmit = (data: EmployeeIncidentFormInput) => {
    const callbacks = {
      onSuccess: () => {
        toast.success(isEdit ? "Incidente actualizado" : "Incidente registrado");
        onOpenChange(false);
      },
      onError: (error: unknown) =>
        toast.error(
          isEdit
            ? "No se pudo actualizar el incidente"
            : "No se pudo registrar el incidente",
          { description: errorMessage(error) },
        ),
    };
    if (incident) {
      // La fecha de registro no se edita: el backend la rechaza en la actualización.
      const { type, description, startDate, endDate, doctorNote, paidLeave } = data;
      updateIncident.mutate(
        {
          id: incident.id,
          dto: { type, description, startDate, endDate, doctorNote, paidLeave },
        },
        callbacks,
      );
    } else {
      createIncident.mutate({ ...data, employeeId }, callbacks);
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Editar incidente" : "Agregar incidente"}
      description={
        isEdit
          ? "Modificá los datos del incidente seleccionado."
          : "Completá los datos para registrar un nuevo incidente."
      }
    >
      <EmployeeIncidentForm
        key={incident?.id ?? "new"}
        onSubmit={onSubmit}
        isLoading={createIncident.isPending || updateIncident.isPending}
        defaultValues={
          incident
            ? {
                type: incident.type,
                description: incident.description,
                createdAt: toDateInput(incident.createdAt),
                startDate: toDateInput(incident.startDate),
                endDate: toDateInput(incident.endDate),
                doctorNote: incident.doctorNote,
                paidLeave: incident.paidLeave,
              }
            : undefined
        }
        isEdit={isEdit}
        onCancel={() => onOpenChange(false)}
        error={null}
      />
    </FormDialog>
  );
}
