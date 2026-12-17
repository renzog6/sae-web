// filepath: sae-frontend/components/equipment/equipment-ownership-card.tsx
"use client";

import { useState, type FormEvent } from "react";
import { Repeat, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FormDialogShell } from "@/components/treasury/cash-box-dialogs";
import { Field, QueryErrorState, SelectField } from "@/components/treasury/treasury-ui";
import { todayAr } from "@/components/employees/employee-account-dialogs";
import { useCompanies } from "@/lib/hooks/useCompanies";
import {
  useChangeEquipmentOwner,
  useEquipmentOwnerships,
  useUndoEquipmentOwnerChange,
} from "@/lib/hooks/useEquipmentOwnerships";
import {
  ownershipReasonLabels,
  selectableOwnershipReasons,
  type SelectableOwnershipReason,
} from "@/lib/types/domain/equipment-ownership";
import { formatDate } from "@/lib/utils/date";

interface EquipmentOwnershipCardProps {
  equipmentId: number;
  /** Titular actual (para no ofrecerlo como destino). */
  currentCompanyId?: number | null;
  isAdmin: boolean;
}

/** Titulares del equipo: historial de períodos, cambio y deshacer (ADMIN). */
export function EquipmentOwnershipCard({
  equipmentId,
  currentCompanyId,
  isAdmin,
}: EquipmentOwnershipCardProps) {
  const ownerships = useEquipmentOwnerships(equipmentId);
  const [changeOpen, setChangeOpen] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const undo = useUndoEquipmentOwnerChange(equipmentId, () => setUndoOpen(false));

  const periods = ownerships.data ?? [];
  const open = periods.find((p) => p.endDate === null);
  const canUndo = !!open && open.reason !== "INITIAL";

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="text-base">Titulares</CardTitle>
        {isAdmin && (
          <CardAction className="flex gap-2">
            {canUndo && (
              <Button variant="outline" size="sm" onClick={() => setUndoOpen(true)}>
                <Undo2 aria-hidden />
                Deshacer último cambio
              </Button>
            )}
            <Button size="sm" onClick={() => setChangeOpen(true)}>
              <Repeat aria-hidden />
              Cambiar titular
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {ownerships.isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando titulares…</p>
        ) : ownerships.error ? (
          <QueryErrorState error={ownerships.error} />
        ) : periods.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            El equipo no tiene titulares registrados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Empresa</th>
                  <th className="py-2 pr-4 font-medium">Desde</th>
                  <th className="py-2 pr-4 font-medium">Hasta</th>
                  <th className="py-2 pr-4 font-medium">Motivo</th>
                  <th className="py-2 pr-4 font-medium">Observación</th>
                  <th className="py-2 font-medium">Registrado por</th>
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => (
                  <tr key={p.id} className="border-b last:border-0 align-top">
                    <td className="py-2 pr-4">
                      <span className="font-medium">{p.company.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        CUIT {p.company.cuit}
                      </span>
                    </td>
                    <td className="py-2 pr-4">{p.startDate ? formatDate(p.startDate) : "—"}</td>
                    <td className="py-2 pr-4">
                      {p.endDate ? (
                        formatDate(p.endDate)
                      ) : (
                        <Badge>Actual</Badge>
                      )}
                    </td>
                    <td className="py-2 pr-4">{ownershipReasonLabels[p.reason]}</td>
                    <td className="py-2 pr-4 whitespace-pre-line">{p.observation ?? "—"}</td>
                    <td className="py-2">{p.user?.name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      {isAdmin && (
        <ChangeOwnerDialog
          equipmentId={equipmentId}
          currentCompanyId={currentCompanyId}
          open={changeOpen}
          onOpenChange={setChangeOpen}
        />
      )}

      <AlertDialog open={undoOpen} onOpenChange={setUndoOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deshacer último cambio</AlertDialogTitle>
            <AlertDialogDescription>
              Se borra el titular actual
              {open ? ` (${open.company.name})` : ""} y vuelve a regir el
              anterior. ¿Seguro?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={undo.isPending}
              onClick={(e) => {
                e.preventDefault();
                undo.mutate();
              }}
            >
              {undo.isPending ? "Deshaciendo…" : "Deshacer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function ChangeOwnerDialog({
  equipmentId,
  currentCompanyId,
  open,
  onOpenChange,
}: {
  equipmentId: number;
  currentCompanyId?: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const companiesQuery = useCompanies({ take: 0, isOwn: true });
  const companies = (
    (companiesQuery.data as { data?: Array<{ id: number; name: string; cuit?: string }> } | undefined)
      ?.data ?? []
  ).filter((c) => c.id !== currentCompanyId);

  const [companyId, setCompanyId] = useState("");
  const [startDate, setStartDate] = useState(todayAr);
  const [reason, setReason] = useState<SelectableOwnershipReason>("TRANSFER");
  const [observation, setObservation] = useState("");

  const change = useChangeEquipmentOwner(equipmentId, () => {
    setCompanyId("");
    setObservation("");
    onOpenChange(false);
  });
  const valid = !!companyId && !!startDate;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || change.isPending) return;
    change.mutate({
      companyId: Number(companyId),
      startDate,
      reason,
      observation: observation.trim() || undefined,
    });
  }

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Cambiar titular"
      description="Cierra el período del titular actual y abre uno nuevo desde la fecha indicada. Sólo se puede elegir una empresa propia."
    >
      <form className="space-y-4" onSubmit={submit}>
        <SelectField
          label="Nueva empresa titular"
          id="ownership-company"
          required
          value={companyId}
          disabled={companiesQuery.isLoading}
          onChange={(e) => setCompanyId(e.target.value)}
        >
          <option value="">
            {companiesQuery.isLoading ? "Cargando…" : "Seleccioná una empresa"}
          </option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fecha del cambio" htmlFor="ownership-date">
            <Input
              id="ownership-date"
              type="date"
              required
              max={todayAr()}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
          <SelectField
            label="Motivo"
            id="ownership-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as SelectableOwnershipReason)}
          >
            {selectableOwnershipReasons.map((r) => (
              <option key={r} value={r}>
                {ownershipReasonLabels[r]}
              </option>
            ))}
          </SelectField>
        </div>
        <Field label="Observación (opcional)" htmlFor="ownership-observation">
          <Input
            id="ownership-observation"
            maxLength={191}
            value={observation}
            onChange={(e) => setObservation(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!valid || change.isPending}>
            {change.isPending ? "Guardando…" : "Cambiar titular"}
          </Button>
        </DialogFooter>
      </form>
    </FormDialogShell>
  );
}
